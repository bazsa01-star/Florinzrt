import test from 'node:test';
import assert from 'node:assert/strict';
import {supabase as api} from '../src/demo/client.ts';
const roles=['dolgozo','admin','igazgato','osztalyvezeto','karbantartas','munkaruha'];
const depts=['d1','d2','d3'];
const tables=['deleted_demo_accounts','anonymous_owners','profiles','user_roles','user_departments','departments','ideas','idea_departments','bugs','bug_departments','clothing_types','clothing_sizes','clothing_requests','comments'];
const statuses={ideas:['bekuldve','fuggo','folyamatban','megvalositva','elutasitva','archivalva'],bugs:['bekuldve','fuggo','folyamatban','kesz','elutasitva','archivalva'],clothing_requests:['bekuldve','fuggo','folyamatban','kesz','elutasitva','archivalva']};
const actor='demo-worker',other='demo-admin';
const row=(id,user_id,status='bekuldve')=>({id,user_id,status,title:id,description:id,created_at:'2026-01-01'});
const base=Object.fromEntries(tables.map(t=>[t,[]]));
base.profiles=[{id:actor,username:actor},{id:other,username:other}];
base.user_roles=[{user_id:actor,role:'dolgozo'},{user_id:other,role:'admin'},{user_id:other,role:'dolgozo'}];
base.departments=depts.map(id=>({id,name:id}));
base.ideas=[row('own-idea',actor),{...row('anonymous-own',null),is_anonymous:true},...depts.map(d=>row('idea-'+d,other)),row('idea-none',other)];
base.anonymous_owners=[{idea_id:'anonymous-own',user_id:actor}];
base.idea_departments=depts.map(d=>({idea_id:'idea-'+d,department_id:d}));
base.bugs=[row('own-bug',actor),row('other-bug',other)];
base.clothing_types=[{id:'type1',name:'Póló'}];base.clothing_sizes=[{id:'size1',name:'L'}];
base.clothing_requests=[{id:'own-clothes',user_id:actor,status:'fuggo',clothing_type_id:'type1',clothing_size_id:'size1',quantity:1},{id:'other-clothes',user_id:other,status:'fuggo',clothing_type_id:'type1',clothing_size_id:'size1',quantity:1}];
let state,revision,checks=0;
globalThis.fetch=async(path,opts={})=>{
  if(opts.method==='PUT'){const body=JSON.parse(opts.body);assert.equal(body.revision,revision);state=structuredClone(body.state);return Response.json({revision:++revision,loginReady:[]});}
  return Response.json({revision,state,accounts:[],loginReady:[]});
};
const sign=async id=>assert.equal((await api.auth.signInWithPassword({email:id+'@demo.invalid'})).error,null);
const subset=(list,mask)=>list.filter((_,i)=>mask&(1<<i));
const get=async(t,id)=>api.from(t).select().eq('id',id).single();
const update=async(t,id,status)=>api.from(t).update({status}).eq('id',id).select('id').single();
const del=async(t,id)=>api.from(t).delete().eq('id',id).select('id').single();
const check=(actual,expected,msg)=>{checks++;assert.equal(actual,expected,msg);};
test('512 role and department settings: visibility, permissions, every defined status and permanent deletion',async()=>{
 for(let r=0;r<64;r++)for(let d=0;d<8;d++){
  const selected=subset(roles,r),assigned=subset(depts,d),label=JSON.stringify({selected,assigned});
  const admin=selected.includes('admin'),director=selected.includes('igazgato'),manager=selected.includes('osztalyvezeto'),maintenance=selected.includes('karbantartas'),clothing=selected.includes('munkaruha');
  state=structuredClone(base);revision=1;
  await api.auth.signOut();await sign(other);
  check(Boolean((await api.functions.invoke('update-user',{body:{userId:actor,roles:selected,departments:assigned}})).error),false,label);
  await api.auth.signOut();await sign(actor);
  const actualRoles=(await api.from('user_roles').select().eq('user_id',actor)).data.map(x=>x.role).sort();
  assert.deepEqual(actualRoles,[...new Set(['dolgozo',...selected])].sort(),label);checks++;
  const actualDept=(await api.from('user_departments').select().eq('user_id',actor)).data.map(x=>x.department_id).sort();
  assert.deepEqual(actualDept,[...assigned].sort(),label);checks++;
  const expectedIdeas=['own-idea','anonymous-own',...depts.filter(x=>admin||director||(manager&&assigned.includes(x))).map(x=>'idea-'+x),...(admin||director?['idea-none']:[])].sort();
  assert.deepEqual((await api.from('ideas').select()).data.map(x=>x.id).sort(),expectedIdeas,label);checks++;
  check(Boolean((await get('bugs','other-bug')).data),admin||maintenance,label);
  check(Boolean((await get('clothing_requests','other-clothes')).data),admin||clothing,label);
  for(const dept of [...depts,'none']){
    const permitted=admin||(dept!=='none'&&manager&&assigned.includes(dept));
    for(const status of statuses.ideas)check(!(await update('ideas','idea-'+dept,status)).error,permitted,label+' idea '+dept+' '+status);
    check(Boolean((await del('ideas','idea-'+dept)).error),true,label+' other idea delete');
  }
  for(const [table,id,permitted] of [['bugs','other-bug',admin||maintenance],['clothing_requests','other-clothes',admin||clothing]]){
    for(const status of statuses[table])check(!(await update(table,id,status)).error,permitted,label+' '+table+' '+status);
    check(Boolean((await del(table,id)).error),true,label+' other delete');
  }
  // User's own records are deletable, even for an administrator.
  for(const [t,id] of [['ideas','own-idea'],['ideas','anonymous-own'],['bugs','own-bug'],['clothing_requests','own-clothes']])check(!(await del(t,id)).error,true,label+' own delete');
  // Master data is editable by the clothing manager or admin, departments only by admin.
  for(const table of ['clothing_types','clothing_sizes','departments']){
    const permitted=admin||(table!=='departments'&&clothing);
    const created=await api.from(table).insert({name:'Matrix tmp'}).select().single();
    check(!created.error,permitted,label+' '+table+' create');
    if(permitted){
      const id=created.data.id;
      check(!(await api.from(table).update({name:'Matrix updated'}).eq('id',id).select().single()).error,true,label);
      check(!(await api.from(table).delete().eq('id',id).select().single()).error,true,label);
    }
  }
  check(!(await api.functions.invoke('create-user',{body:{username:'MatrixUser',password:'TestPass8',roles:[],departments:[]}})).error,admin,label);
 }
 console.log('MATRIX: 512 setting combinations, '+checks+' assertions');
});
test('input errors, blank names, duplicate names, invalid roles/departments, atomic bug/idea submission',async()=>{
 state=structuredClone(base);revision=1;await api.auth.signOut();await sign(other);
 assert.ok((await api.functions.invoke('create-user',{body:{username:'bad',password:'TestPass8',roles:['bogus'],departments:[]}})).error);
 assert.ok((await api.functions.invoke('create-user',{body:{username:'bad',password:'TestPass8',roles:[],departments:['missing']}})).error);
 assert.ok((await api.from('clothing_types').insert({name:'PÓLÓ'})).error);
 assert.ok((await api.from('departments').insert({name:'   '})).error);
 await api.auth.signOut();await sign(actor);
 let count=state.bugs.length;
 assert.ok((await api.rpc('submit_bug',{_title:'Title',_description:'Text',_departments:['missing']})).error);
 assert.equal(state.bugs.length,count);
 const bug=await api.rpc('submit_bug',{_title:'Title',_description:'Text',_departments:['d1','d1','d2']});
 assert.equal(bug.error,null);assert.equal(state.bug_departments.filter(x=>x.bug_id===bug.data).length,2);
 assert.ok((await api.from('bugs').insert({user_id:other,title:'Fake',description:'Fake'})).error);
 assert.ok((await api.from('comments').insert({user_id:actor,bug_id:'other-bug',content:'Hidden'})).error);
 assert.ok((await api.from('clothing_requests').insert({user_id:actor,clothing_type_id:'type1',clothing_size_id:'size1',quantity:0})).error);
 assert.ok((await api.from('clothing_requests').insert({user_id:actor,clothing_type_id:'missing',clothing_size_id:'size1',quantity:1})).error);
 const idea=await api.rpc('submit_idea',{_title:'Title',_description:'Text',_anonymous:true,_departments:['d1','d1']});
 assert.equal(idea.error,null);assert.equal(state.idea_departments.filter(x=>x.idea_id===idea.data).length,1);
});
