import test from 'node:test';
import assert from 'node:assert/strict';
import {supabase as api} from '../src/demo/client.ts';
let state=null,revision=0,rejectSave=false;
const accounts=[{id:'demo-istvan',username:'István',role:'dolgozo'}];
globalThis.fetch=async (url,options={})=>{
  if(url==='/api/demo-login')return Response.json(accounts[0]);
  if(options.method==='PUT'){
    if(rejectSave)return Response.json({}, {status:503});
    const body=JSON.parse(options.body);assert.equal(body.revision,revision);
    state=structuredClone(body.state);revision++;
    return Response.json({revision});
  }
  return Response.json({state,revision,accounts});
};
const login=async(email='demo-admin@demo.invalid')=>assert.equal((await api.auth.signInWithPassword({email,password:'123'})).error,null);
const get=async(table,id)=>(await api.from(table).select().eq('id',id).single());
test('archive stays in storage, active filter excludes it, restore persists; delete cascades',async()=>{
  await login();
  for(const [table,id,link] of [['ideas','i1','idea_id'],['bugs','b1','bug_id'],['clothing_requests','c1','clothing_request_id']]){
    await api.from('comments').insert({[link]:id,user_id:'demo-admin',content:'Test'});
    const previous=(await get(table,id)).data.status;
    assert.equal((await api.from(table).update({status:'archivalva'}).eq('id',id).select('id').single()).error,null);
    assert.equal(state[table].find(x=>x.id===id).status,'archivalva');
    assert.equal((await api.from(table).select().neq('status','archivalva').eq('id',id)).data.length,0);
    assert.ok((await api.from('comments').select().eq(link,id)).data.length);
    await api.auth.signOut();await login();
    assert.equal((await get(table,id)).data.status,'archivalva');
    assert.equal((await api.from(table).update({status:previous}).eq('id',id).select('id').single()).error,null);
    assert.equal((await get(table,id)).data.status,previous);
    assert.ok((await api.from(table).delete().eq('id',id).select('id').single()).error);
    assert.ok((await get(table,id)).data);
    await api.auth.signOut();await login('demo-worker@demo.invalid');
    assert.equal((await api.from(table).delete().eq('id',id).select('id').single()).error,null);
    await api.auth.signOut();await login();
    assert.ok((await get(table,id)).error);
    assert.equal(state.comments.some(x=>x[link]===id),false);
    assert.ok((await api.from(table).delete().eq('id',id).select('id').single()).error);
  }
  assert.equal(state.idea_departments.some(x=>x.idea_id==='i1'),false);
  assert.equal(state.bug_departments.some(x=>x.bug_id==='b1'),false);
});
test('failed save rolls back, worker cannot delete other users records, referenced type cannot be removed',async()=>{
  await api.auth.signOut();await login('demo-worker@demo.invalid');
  rejectSave=true;assert.ok((await api.from('ideas').delete().eq('id','i2').select('id').single()).error);
  assert.equal((await get('ideas','i2')).error,null);rejectSave=false;
  assert.equal((await api.from('clothing_requests').insert({id:'r-new',user_id:'demo-worker',clothing_type_id:'t1',clothing_size_id:'s1',quantity:1})).error,null);
  await api.auth.signOut();await login();
  assert.ok((await api.from('clothing_types').delete().eq('id','t1').select('id').single()).error);
  await api.auth.signOut();await login('István');
  assert.ok((await api.from('ideas').delete().eq('id','i2').select('id').single()).error);
  await api.auth.signOut();await login();
  assert.equal((await get('ideas','i2')).error,null);
});
test('named demo account deletion persists and cannot log in again; base administrator protected',async()=>{
  assert.ok((await api.functions.invoke('delete-user',{body:{userId:'demo-admin'}})).error);
  await api.auth.signOut();await login('István');
  await api.from('bugs').insert({id:'named-own',title:'Own test',description:'Test description',user_id:'demo-istvan'});
  await api.auth.signOut();await login();
  assert.ok((await api.functions.invoke('delete-user',{body:{userId:'demo-istvan'}})).error);
  assert.ok((await get('bugs','named-own')).data);
  await api.auth.signOut();await login('István');
  assert.equal((await api.from('bugs').delete().eq('id','named-own').select('id').single()).error,null);
  await api.auth.signOut();await login();
  assert.equal((await api.functions.invoke('delete-user',{body:{userId:'demo-istvan'}})).error,null);
  assert.ok(state.deleted_demo_accounts.some(x=>x.id==='demo-istvan'));
  await api.auth.signOut();
  assert.ok((await api.auth.signInWithPassword({email:'István',password:'123'})).error);
  await login();
  assert.ok((await get('profiles','demo-istvan')).error);
});

test('admin may delete own submissions but cannot delete another submitter or indirectly cascade via account removal',async()=>{
  await login();
  await api.from('bugs').insert({id:'admin-own',user_id:'demo-admin',title:'Own admin bug',description:'Test description'});
  assert.equal((await api.from('bugs').delete().eq('id','admin-own').select('id').single()).error,null);
  assert.ok((await api.functions.invoke('delete-user',{body:{userId:'demo-worker'}})).error);
  assert.ok((await get('ideas','i2')).data);
});
test('anonymous idea is visible to its sender and can only be deleted by them',async()=>{
  await api.auth.signOut();await login('demo-worker@demo.invalid');
  const sent=await api.rpc('submit_idea',{_title:'Anonim próba',_description:'Fiktív',_anonymous:true,_departments:[]});
  assert.equal(sent.error,null);const id=sent.data;
  assert.equal((await get('ideas',id)).data.is_own,true);
  assert.equal((await get('ideas',id)).data.user_id,null);
  await api.auth.signOut();await login();
  assert.equal((await get('ideas',id)).data.is_own,false);
  assert.ok((await api.from('ideas').delete().eq('id',id).select('id').single()).error);
  assert.equal((await api.from('ideas').update({status:'archivalva'}).eq('id',id).select('id').single()).error,null);
  await api.auth.signOut();await login('demo-worker@demo.invalid');
  assert.equal((await get('ideas',id)).data.is_own,true);
  assert.equal((await api.from('ideas').delete().eq('id',id).select('id').single()).error,null);
  assert.equal(state.anonymous_owners.some(x=>x.idea_id===id),false);
});

test('new demo account creation rejects seven characters, accepts eight, never saves passwords',async()=>{
  await api.auth.signOut();await login();
  let before=state.profiles.length;
  assert.ok((await api.functions.invoke('create-user',{body:{username:'Min8-invalid',password:'1234567'}})).error);
  assert.equal(state.profiles.length,before);
  assert.equal((await api.functions.invoke('create-user',{body:{username:'Min8-valid',password:'12345678'}})).error,null);
  assert.equal(state.profiles.length,before+1);
  assert.equal(JSON.stringify(state).includes('12345678'),false);
  assert.ok((await api.functions.invoke('create-user',{body:{username:'Min8-overflow',password:'é'.repeat(37)}})).error);
});
