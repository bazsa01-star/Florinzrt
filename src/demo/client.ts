// Demo-only client: same-origin durable sandbox, no real credentials or Supabase requests.
// Vite aliases this module on the dedicated demo build; never use it for production.
const date = new Date().toISOString();
const profile = (id: string, username: string, full_name: string) => ({ id, username, full_name, created_at: date });
const row = (id: string, user_id: string | null, title: string, description: string, status: string) => ({
  id, user_id, title, description, status, created_at: date, updated_at: date
});
const db: Record<string, any[]> = {
  deleted_demo_accounts: [],
  anonymous_owners: [],
  profiles: [profile('demo-admin','demo-admin','Teszt Adminisztrátor'),profile('demo-worker','demo-worker','Teszt Dolgozó')],
  user_roles: [{user_id:'demo-admin',role:'admin'},{user_id:'demo-admin',role:'dolgozo'},{user_id:'demo-worker',role:'dolgozo'}],
  user_departments: [{user_id:'demo-worker',department_id:'d1'}],
  departments: [{id:'d1',name:'Raktár'},{id:'d2',name:'Gyártás'},{id:'d3',name:'Karbantartás'}],
  ideas: [
    {...row('i1','demo-worker','Raklapok jelölése','Javaslat az áttekinthetőbb tárolási helyekre.','folyamatban'),is_anonymous:false},
    {...row('i2','demo-worker','Gyorsabb anyagkiadás','Egységesített kiadási ellenőrzőlista.','bekuldve'),is_anonymous:false},
    {...row('i3',null,'Jobb belső tájékoztatás','Minta névtelen fejlesztési ötlet.','megvalositva'),is_anonymous:true}
  ],
  idea_departments:[{idea_id:'i1',department_id:'d1'},{idea_id:'i2',department_id:'d1'},{idea_id:'i3',department_id:'d2'}],
  bugs: [row('b1','demo-worker','Sérült raklapjelölés','A mintacímke cserére szorul.','bekuldve'),row('b2','demo-worker','Polcfelirat hiánya','A mintafelirat pótlása szükséges.','kesz')],
  bug_departments:[{bug_id:'b1',department_id:'d1'},{bug_id:'b2',department_id:'d1'}],
  clothing_types:[{id:'t1',name:'Póló'},{id:'t2',name:'Nadrág'},{id:'t3',name:'Védőcipő'}],
  clothing_sizes:[{id:'s1',name:'M'},{id:'s2',name:'L'},{id:'s3',name:'XL'},{id:'s4',name:'42'}],
  clothing_requests:[{id:'c1',user_id:'demo-worker',clothing_type_id:'t1',clothing_size_id:'s2',quantity:2,notes:'Mintaigény',status:'fuggo',created_at:date}],
  comments:[{id:'m1',user_id:'demo-admin',idea_id:'i1',content:'Köszönjük a mintaötletet!',created_at:date}],
};
const seed = structuredClone(db);
let catalog: {id:string,username:string}[] = [];
let loginReady = new Set<string>();
let revision = 0;
let loaded = false;
let queue: Promise<unknown> = Promise.resolve();
function replaceState(state: Record<string, any[]>) {
  for (const key of Object.keys(db)) db[key] = structuredClone(state[key] ?? seed[key]);
}
async function loadState() {
  const response = await fetch('/api/demo-state', { credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) throw new Error('A mentett tesztadatok nem tölthetők be.');
  const data = await response.json();
  if (!Number.isSafeInteger(data.revision)) throw new Error('Érvénytelen tesztadat-válasz.');
  replaceState(data.state ?? seed);
  catalog = Array.isArray(data.accounts) ? data.accounts : [];
  for (const account of catalog) {
    if (db.deleted_demo_accounts.some(r=>r.id===account.id)) continue;
    if (!db.profiles.some(p=>p.id === account.id)) db.profiles.push(profile(account.id,account.username,account.username));
    if (!db.user_roles.some(r=>r.user_id === account.id)) db.user_roles.push({user_id:account.id,role:'dolgozo'});
  }
  loginReady = new Set(Array.isArray(data.loginReady)?data.loginReady:[]);
  revision = data.revision;
  loaded = true;
}
type CredentialChange = {id:string,password:string};
async function mutate(action: () => any, credentialChange:()=>CredentialChange|undefined=()=>undefined) {
  const job = queue.then(async () => {
    if (!loaded || !session) return failure('A mentéshez előbb válassz tesztfiókot.');
    const before = structuredClone(db);
    try {
      const value = action();
      if (value.error) { replaceState(before); return value; }
      const response = await fetch('/api/demo-state', {
        method: 'PUT', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision, state: db, credentialChange:credentialChange() }),
      });
      if (response.status === 409) {
        replaceState(before);
        await loadState();
        return failure('A tesztadatok egy másik ablakban változtak. Frissült az adatállapot; ismételd meg a műveletet.');
      }
      if (!response.ok) {const error=await response.json().catch(()=>null);throw new Error(error?.error||'A tesztadatok mentése sikertelen.');}
      const saved = await response.json();
      revision = saved.revision;
      if(Array.isArray(saved.loginReady))loginReady=new Set(saved.loginReady);
      return value;
    } catch (error) {
      replaceState(before);
      return failure(error instanceof Error ? error.message : 'Mentési hiba.');
    }
  });
  queue = job.then(() => undefined, () => undefined);
  return job;
}
let session: any = null;
const listeners = new Set<(event:string,session:any)=>void>();
const roles = () => db.user_roles.filter(r=>r.user_id===session?.user?.id).map(r=>r.role);
const admin = () => roles().includes('admin');
const result = (data:any) => ({data,error:null});
const failure = (message:string) => ({data:null,error:{message}});
const emit = (event:string) => listeners.forEach(fn=>fn(event,session));
const id = () => crypto.randomUUID();
const normalizeLogin=(value:any)=>typeof value==='string'?value.trim().normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase():'';
const fixedLogin=(id:string)=>['demo-admin','demo-worker'].includes(id);
const catalogLogin=(id:string)=>catalog.some(a=>a.id===id);
const hasLogin=(id:string)=>fixedLogin(id)||catalogLogin(id)||loginReady.has(id);
const validName=(value:any,except?:string)=>{
  const key=normalizeLogin(value);
  return Boolean(key&&key.length<=50&&!db.profiles.some(p=>p.id!==except&&normalizeLogin(p.username)===key)&&!catalog.some(a=>a.id!==except&&normalizeLogin(a.username)===key));
};
const validPassword=(value:any,min:number)=>typeof value==='string'&&Array.from(value).length>=min&&new TextEncoder().encode(value).length<=72;
const one = (table:string,key:string) => db[table]?.find(r=>r.id===key)??null;
const ownSubmission = (table:string,r:any) => Boolean(session && (r.user_id === session.user.id ||
  (table==='ideas' && db.anonymous_owners.some(x=>x.idea_id===r.id&&x.user_id===session.user.id))));
const submissionTables=['ideas','bugs','clothing_requests'];
const masterTables=['departments','clothing_types','clothing_sizes'];
const roleNames=['igazgato','osztalyvezeto','dolgozo','admin','karbantartas','munkaruha'];
const allowedStatuses:Record<string,string[]>={ideas:['bekuldve','fuggo','folyamatban','megvalositva','elutasitva','archivalva'],bugs:['bekuldve','fuggo','folyamatban','kesz','elutasitva','archivalva'],clothing_requests:['bekuldve','fuggo','folyamatban','kesz','elutasitva','archivalva']};
const inDepartment=(r:any)=>db.idea_departments.some(x=>x.idea_id===r.id&&db.user_departments.some(d=>d.user_id===session?.user.id&&d.department_id===x.department_id));
const canManageMaster=(table:string)=>admin()||(['clothing_types','clothing_sizes'].includes(table)&&roles().includes('munkaruha'));
const validDepartments=(ids:any)=>Array.isArray(ids)&&ids.every(d=>db.departments.some(x=>x.id===d));
const validAssignments=(rs:any,ds:any)=>Array.isArray(rs)&&rs.every(r=>roleNames.includes(r))&&validDepartments(ds);
function canStatus(table:string,r:any,status:string){
  if(admin())return true;
  if(table==='ideas')return roles().includes('osztalyvezeto')&&inDepartment(r);
  if(table==='bugs')return roles().includes('karbantartas');
  if(table==='clothing_requests')return roles().includes('munkaruha')||(ownSubmission(table,r)&&r.status!=='archivalva'&&status==='kesz');
  return false;
}
const validText=(v:any,max:number)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const commentParent=(r:any)=>{const pairs=[['ideas','idea_id'],['bugs','bug_id'],['clothing_requests','clothing_request_id']].filter(([,k])=>r[k]!=null);return pairs.length===1&&db[pairs[0][0]].some(x=>x.id===r[pairs[0][1]]&&visible(pairs[0][0],x));};
function visible(table:string,r:any){
  if(!session)return false;
  if(admin())return true;
  if(table==='ideas')return ownSubmission(table,r)||roles().includes('igazgato')||
    (roles().includes('osztalyvezeto')&&inDepartment(r));
  if(table==='bugs')return r.user_id===session.user.id||roles().includes('karbantartas');
  if(table==='clothing_requests')return r.user_id===session.user.id||roles().includes('munkaruha');
  if(['user_roles','user_departments'].includes(table))return r.user_id===session.user.id;
  if(table==='comments')return ['ideas','bugs','clothing_requests'].some((t,i)=>{const key=[r.idea_id,r.bug_id,r.clothing_request_id][i];return key&&db[t].some(x=>x.id===key&&visible(t,x));});
  if(table==='idea_departments'||table==='bug_departments'){
    const t=table==='idea_departments'?'ideas':'bugs';return db[t].some(x=>x.id===(r.idea_id??r.bug_id)&&visible(t,x));
  }
  return true;
}
function enrich(table:string,r:any){
  const copy={...r};
  if(table==='profiles'){
    copy.login_ready=hasLogin(r.id);
    copy.login_fixed=fixedLogin(r.id);
    copy.user_roles=db.user_roles.filter(x=>x.user_id===r.id);
    copy.user_departments=db.user_departments.filter(x=>x.user_id===r.id);
  }
  if('user_id' in r)copy.profiles=one('profiles',r.user_id);
  if(table==='ideas')copy.is_own=ownSubmission(table,r);
  if(table==='ideas')copy.idea_departments=db.idea_departments.filter(x=>x.idea_id===r.id).map(x=>({...x,departments:one('departments',x.department_id)}));
  if(table==='bugs')copy.bug_departments=db.bug_departments.filter(x=>x.bug_id===r.id).map(x=>({...x,departments:one('departments',x.department_id)}));
  if(table==='clothing_requests'){copy.clothing_types=one('clothing_types',r.clothing_type_id);copy.clothing_sizes=one('clothing_sizes',r.clothing_size_id);}
  return copy;
}
function removeRows(table:string, rows:any[]) {
  const ids=new Set(rows.map(r=>r.id));
  const links:Record<string,string>={ideas:'idea_id',bugs:'bug_id',clothing_requests:'clothing_request_id'};
  if(links[table]) {
    const key=links[table];
    db.comments=db.comments.filter(r=>!ids.has(r[key]));
    if(table==='ideas'){db.idea_departments=db.idea_departments.filter(r=>!ids.has(r.idea_id));db.anonymous_owners=db.anonymous_owners.filter(r=>!ids.has(r.idea_id));}
    if(table==='bugs')db.bug_departments=db.bug_departments.filter(r=>!ids.has(r.bug_id));
  }
  if(table==='departments')for(const name of ['user_departments','idea_departments','bug_departments'])db[name]=db[name].filter(r=>!ids.has(r.department_id));
  db[table]=db[table].filter(r=>!rows.includes(r));
}
function mayChange(table:string,row:any,operation:string){
  if(operation==='delete'&&submissionTables.includes(table))return ownSubmission(table,row);
  if(operation==='delete'&&table==='comments')return row.user_id===session.user.id;
  if(masterTables.includes(table))return canManageMaster(table);
  if(admin())return true;
  const own=row.user_id===session.user.id;
  if(table==='ideas')return own||(operation==='update'&&roles().includes('osztalyvezeto')&&inDepartment(row));
  if(table==='bugs')return own||roles().includes('karbantartas');
  if(table==='clothing_requests')return own||roles().includes('munkaruha');
  if(table==='profiles')return row.id===session.user.id&&operation==='update';
  if(table==='comments')return own;
  return ['idea_departments','bug_departments'].includes(table)&&visible(table,row);
}
class Query {
  private filters: ((r:any)=>boolean)[]=[];
  private sort?: {key:string,ascending:boolean};
  private op='select'; private values:any; private first=false;
  constructor(private table:string){}
  select(_fields='*'){return this;}
  eq(key:string,value:any){this.filters.push(r=>r[key]===value);return this;}
  neq(key:string,value:any){this.filters.push(r=>r[key]!==value);return this;}
  in(key:string,values:any[]){this.filters.push(r=>values.includes(r[key]));return this;}
  order(key:string,options:any={}){this.sort={key,ascending:options.ascending!==false};return this;}
  single(){this.first=true;return this;}
  insert(values:any){this.op='insert';this.values=values;return this;}
  update(values:any){this.op='update';this.values=values;return this;}
  delete(){this.op='delete';return this;}
  then(resolve:any,reject:any){return Promise.resolve().then(()=>this.run()).then(resolve,reject);}
  private run(){
    return this.op === 'select' ? this.execute() : mutate(() => this.execute());
  }
  private execute(){
    if(!session||!db[this.table]||['anonymous_owners','deleted_demo_accounts'].includes(this.table))return failure('A tesztművelet nem érhető el.');
    const table=this.table, rows=db[table];let found=rows.filter(r=>visible(table,r)&&this.filters.every(f=>f(r)));
    if(this.op!=='select'&&!admin()&&!['ideas','bugs','clothing_requests','comments','bug_departments','idea_departments','profiles'].includes(table)&&!canManageMaster(table))return failure('Nincs demo jogosultság.');
    if(this.op==='update'&&submissionTables.includes(table)&&Object.hasOwn(this.values??{},'status')){
      if(!allowedStatuses[table].includes(this.values.status)||found.some(r=>!canStatus(table,r,this.values.status)))return failure('Ehhez a státuszhoz nincs jogosultság vagy érvénytelen.');
    }
    if(this.op==='update'&&submissionTables.includes(table)&&['user_id','is_anonymous','id'].some(k=>Object.hasOwn(this.values??{},k)))return failure('A beküldő nem módosítható.');
    if(this.op!=='select'&&['profiles','user_roles','user_departments'].includes(table))return failure('A felhasználókezelésből módosítható.');
    if(this.op==='delete'&&submissionTables.includes(table)&&found.some(r=>!ownSubmission(table,r)))return failure('Véglegesen csak a beküldő törölheti a saját bejegyzését.');
    if((this.op==='delete'||this.op==='update')&&found.some(r=>!mayChange(table,r,this.op)))return failure('Nincs jogosultság ehhez a művelethez.');
    if(this.op==='delete'&&['clothing_types','clothing_sizes'].includes(table)){
      const key=table==='clothing_types'?'clothing_type_id':'clothing_size_id';
      if(found.some(item=>db.clothing_requests.some(r=>r[key]===item.id)))return failure('Nem törölhető: meglévő munkaruhaigény hivatkozik rá.');
    }
    if(masterTables.includes(table)&&['insert','update'].includes(this.op)){
      const inputs=Array.isArray(this.values)?this.values:[this.values];
      const keys=inputs.map(x=>normalizeLogin(x?.name));
      if(keys.some(k=>!k||k.length>100)||new Set(keys).size!==keys.length||keys.some(k=>rows.some(r=>!found.includes(r)&&normalizeLogin(r.name)===k))||(this.op==='insert'&&keys.some(k=>rows.some(r=>normalizeLogin(r.name)===k))))return failure('A megnevezés üres vagy már létezik.');
      for(const value of inputs)value.name=value.name.trim();
    }
    if(this.op==='insert'){
      const inputs=Array.isArray(this.values)?this.values:[this.values];
      if(submissionTables.includes(table)&&inputs.some(r=>r.user_id!==session.user.id))return failure('Csak saját nevedben küldhetsz be.');
      if(['ideas','bugs'].includes(table)&&inputs.some(r=>!validText(r.title,500)||!validText(r.description,20000)))return failure('Érvénytelen beküldés.');
      if(table==='ideas')return failure('Az ötletbeküldő műveletet használd.');
      if(table==='clothing_requests'&&inputs.some(r=>!one('clothing_types',r.clothing_type_id)||!one('clothing_sizes',r.clothing_size_id)||!Number.isInteger(r.quantity)||r.quantity<1||r.quantity>1000))return failure('Érvénytelen ruhaigény.');
      if(table==='comments'&&inputs.some(r=>r.user_id!==session.user.id||!validText(r.content,20000)||!commentParent(r)))return failure('Érvénytelen hozzászólás vagy nincs hozzáférés.');
      if(['bug_departments','idea_departments'].includes(table)&&inputs.some(r=>!one('departments',r.department_id)||!db[table==='bug_departments'?'bugs':'ideas'].some(x=>x.id===(r.bug_id??r.idea_id)&&ownSubmission(table==='bug_departments'?'bugs':'ideas',x))))return failure('Érvénytelen osztály-hozzárendelés.');
      found=(Array.isArray(this.values)?this.values:[this.values]).map(r=>({id:id(),created_at:new Date().toISOString(),...r,status:table==='clothing_requests'?'fuggo':'bekuldve'}));
      rows.push(...found);
    }else if(this.op==='update'){found.forEach(r=>Object.assign(r,this.values));}
    else if(this.op==='delete'){removeRows(table,found);}
    if(this.sort){const {key,ascending}=this.sort;found.sort((a,b)=>String(a[key]??'').localeCompare(String(b[key]??''))*(ascending?1:-1));}
    const data=structuredClone(found.map(r=>enrich(table,r)));
    return this.first?(data[0]?result(data[0]):failure('Nincs ilyen mintarekord.')):result(data);
  }
}
function assignments(user_id:string,rs:string[],departments:string[]){
  db.user_roles=db.user_roles.filter(x=>x.user_id!==user_id);
  db.user_roles.push(...[...new Set(['dolgozo',...rs])].map(role=>({user_id,role})));
  db.user_departments=db.user_departments.filter(x=>x.user_id!==user_id);
  db.user_departments.push(...[...new Set(departments)].map(department_id=>({user_id,department_id})));
}
export const supabase:any={
  auth:{
    async getSession(){return result({session});},
    onAuthStateChange(fn:any){listeners.add(fn);return {data:{subscription:{unsubscribe:()=>listeners.delete(fn)}}};},
    async signInWithPassword({email,password}:any){
      let who=email==='demo-admin@demo.invalid'?'demo-admin':email==='demo-worker@demo.invalid'?'demo-worker':null;
      try {
        if (!who) {
          const response = await fetch('/api/demo-login', {
            method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json'},
            body:JSON.stringify({username:email,password}),
          });
          if (!response.ok) return failure(response.status===401 ? 'Hibás tesztfelhasználónév vagy jelszó.' : 'A tesztbelépés nem érhető el.');
          who = (await response.json()).id;
        }
        await queue;
        await loadState();
        if(!db.profiles.some(p=>p.id===who))return failure('A tesztfiók már nem aktív.');
      } catch(error) {
        return failure(error instanceof Error ? error.message : 'A tesztadatok nem érhetők el.');
      }
      session={user:{id:who,email},access_token:'demo-only',refresh_token:'demo-only'};
      emit('SIGNED_IN');return result({session,user:session.user});
    },
    async signOut(){await queue;session=null;loaded=false;emit('SIGNED_OUT');return result(null);},
    async updateUser({password}:any){
      let credential:CredentialChange|undefined;
      return mutate(()=>{
        if(!session||fixedLogin(session.user.id))return failure('Az alap tesztfiók jelszava védett.');
        if(!validPassword(password,12))return failure('A jelszó legalább 12 karakter, legfeljebb 72 bájt legyen!');
        credential={id:session.user.id,password};return result({user:session.user});
      },()=>credential);
    }
  },
  from(table:string){return new Query(table);},
  async rpc(name:string,args:any){
    return mutate(() => {
    if(!session)return failure('Nincs demo munkamenet.');
    if(name==='submit_idea'||name==='submit_bug'){
      if(!validText(args._title,500)||!validText(args._description,20000)||!validDepartments(args._departments))return failure('Érvénytelen beküldési adatok.');
      const newId=id();
      if(name==='submit_bug'){db.bugs.push(row(newId,session.user.id,args._title,args._description,'bekuldve'));db.bug_departments.push(...[...new Set<string>(args._departments)].map(department_id=>({bug_id:newId,department_id})));return result(newId);}
      db.ideas.push({...row(newId,args._anonymous?null:session.user.id,args._title,args._description,'bekuldve'),is_anonymous:args._anonymous});
      if(args._anonymous)db.anonymous_owners.push({idea_id:newId,user_id:session.user.id});
      db.idea_departments.push(...[...new Set<string>(args._departments)].map(department_id=>({idea_id:newId,department_id})));
      return result(newId);
    }
    if(name==='admin_set_user_assignments'&&admin()){
      if(!one('profiles',args._user_id)||!validAssignments(args._roles,args._departments))return failure('Érvénytelen szerepkör vagy osztály.');
      if((args._user_id===session.user.id||args._user_id==='demo-admin')&&!args._roles.includes('admin'))return failure('A saját adminisztrátori szerepkör nem távolítható el.');
      assignments(args._user_id,args._roles,args._departments);return result(null);
    }
    return failure('A demo művelet nem engedélyezett.');
    });
  },
  functions:{async invoke(name:string,{body}:any){
    let credential:CredentialChange|undefined;
    return mutate(() => {
    if(!admin())return failure('Csak demo adminisztrátor.');
    if(name==='create-user'){
      if(!validPassword(body?.password,8))return failure('A jelszó legalább 8 karakter, legfeljebb 72 bájt legyen!');
      if(!validName(body?.username))return failure('Érvénytelen vagy már foglalt felhasználónév.');
      if(!validAssignments(body.roles??[],body.departments??[]))return failure('Érvénytelen szerepkör vagy osztály.');
      const userId=id();credential={id:userId,password:body.password};db.profiles.push(profile(userId,body.username.trim(),body.username.trim()));assignments(userId,body.roles??[],body.departments??[]);return result({success:true});
    }
    if(name==='update-user'){
      const p=one('profiles',body.userId);if(!p)return failure('Ismeretlen mintafiók.');
      if((body.username!==undefined||body.password!==undefined)&&fixedLogin(body.userId))return failure('A beépített tesztfiók neve és jelszava nem módosítható.');
      if(body.username!==undefined&&!validName(body.username,body.userId))return failure('Érvénytelen vagy már foglalt felhasználónév.');
      if(body.password!==undefined){
        const min=hasLogin(body.userId)?12:8;
        if(!validPassword(body.password,min))return failure('A jelszó legalább '+min+' karakter, legfeljebb 72 bájt legyen!');
        credential={id:body.userId,password:body.password};
      }
      if(body.roles!==undefined||body.departments!==undefined){
        const allowedRoles=['igazgato','osztalyvezeto','dolgozo','admin','karbantartas','munkaruha'];
        if(!Array.isArray(body.roles)||body.roles.some((r:any)=>!allowedRoles.includes(r))||!Array.isArray(body.departments)||body.departments.some((d:any)=>!db.departments.some(x=>x.id===d)))return failure('Érvénytelen szerepkör vagy osztály.');
        if((body.userId===session.user.id||body.userId==='demo-admin')&&!body.roles.includes('admin'))return failure('Az alap vagy a saját adminisztrátori szerepkör nem távolítható el.');
        assignments(body.userId,body.roles,[...new Set<string>(body.departments)]);
      }
      if(body.username!==undefined)p.username=body.username.trim();return result({success:true});
    }
    if(name==='delete-user'){
      if(body.userId===session.user.id||['demo-admin','demo-worker'].includes(body.userId))return failure('A saját vagy a két alap tesztfiók nem törölhető.');
      if(!one('profiles',body.userId))return failure('A felhasználó már nem létezik.');
      if([...submissionTables,'anonymous_owners','comments'].some(t=>db[t].some(r=>r.user_id===body.userId)))
        return failure('A felhasználónak beküldései vagy hozzászólásai vannak. A fiókja nem törölhető, mert csak ő törölheti a saját beküldéseit.');
      if(catalog.some(a=>a.id===body.userId))db.deleted_demo_accounts.push({id:body.userId});
      db.profiles=db.profiles.filter(x=>x.id!==body.userId);db.user_roles=db.user_roles.filter(x=>x.user_id!==body.userId);db.user_departments=db.user_departments.filter(x=>x.user_id!==body.userId);return result({success:true});
    }
    return failure('Nem elérhető tesztművelet.');
    },()=>credential);
  }}
};
