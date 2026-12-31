import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as nodeModule from 'node:module';
const read = path => readFileSync(new URL('../'+path, import.meta.url),'utf8');
const compiler = nodeModule.stripTypeScriptTypes ? null : (await import('typescript')).default;
const ts = path => nodeModule.stripTypeScriptTypes ? nodeModule.stripTypeScriptTypes(read(path),{mode:'transform'}) : compiler.transpileModule(read(path),{compilerOptions:{target:compiler.ScriptTarget.ES2022,module:compiler.ModuleKind.ESNext}}).outputText;
const moduleUrl = code => 'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
const proofURL=moduleUrl(ts('lib/password-recovery-proof.ts'));
const proof=await import(proofURL);
const key='test-secret';
const now=1700000000000;
let token=proof.requestProof(' User@Example.test ',key,now);
assert(proof.matchesRequest(proof.readProof(token,'request',key,now),'user@example.test'));
assert.equal(proof.readProof(token,'request',key,now+proof.REQUEST_TTL*1000),null);
assert.equal(proof.readProof(token,'grant',key,now),null);
assert.equal(proof.readProof(token+'x','request',key,now),null);
assert.equal(proof.readProof(token,'request','wrong-key',now),null);
token=proof.grantProof('user-a','access-token-a',key,now);
assert(proof.matchesGrant(proof.readProof(token,'grant',key,now),'user-a','access-token-a'));
assert(!proof.matchesGrant(proof.readProof(token,'grant',key,now),'user-b','access-token-a'));
assert(!proof.matchesGrant(proof.readProof(token,'grant',key,now),'user-a','other-token'));
assert.equal(proof.readProof(token,'grant',key,now+proof.GRANT_TTL*1000),null);
assert.equal(proof.passwordProblem('short','short'),'Your new password must be at least 8 characters.');
assert.equal(proof.passwordProblem('long-enough','different'),'The passwords do not match.');
assert.equal(proof.passwordProblem('long-enough','long-enough'),null);

const nextMock=moduleUrl(`export const NextResponse={
  json:(body,opts)=>({body,status:opts?.status||200,headers:opts?.headers}),
  redirect:(url,opts)=>({location:String(url),status:307,headers:opts?.headers,cookies:{set:(...v)=>globalThis.fixture.redirectCookies.push(v)}})
};`);
const serverURL=moduleUrl(ts('lib/password-recovery-server.ts')
  .replace("'@supabase/ssr'",JSON.stringify(moduleUrl('export const createServerClient=(url,key,opts)=>globalThis.fixture.makeClient(opts)')))
  .replace("'next/headers'",JSON.stringify(moduleUrl('export const cookies=async()=>globalThis.fixture.jar')))
  .replace("'next/server'",JSON.stringify(nextMock))
  .replace("'./password-recovery-proof'",JSON.stringify(proofURL)));
const server=await import(serverURL);
const route=await import(moduleUrl(ts('app/auth/recovery/route.ts')
  .replace("'@/lib/password-recovery-server'",JSON.stringify(serverURL))
  .replace("'@/lib/password-recovery-proof'",JSON.stringify(proofURL))));
const callback=await import(moduleUrl(ts('app/auth/callback/route.ts')
  .replace("'next/server'",JSON.stringify(nextMock))
  .replace("'@/lib/supabase-server'",JSON.stringify(moduleUrl('export const createClient=async()=>globalThis.fixture.normalClient')))
  .replace("'@/lib/supabase-admin'",JSON.stringify(moduleUrl('export const createAdminClient=()=>globalThis.fixture.admin')))
  .replace("'@/lib/password-recovery-server'",JSON.stringify(serverURL))));
process.env.PASSWORD_RECOVERY_SIGNING_KEY=key;
process.env.NEXT_PUBLIC_SUPABASE_URL='https://test-project.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='test-anon';
const origin='https://www.rltnl.com';
const req=(action,extra={},from=origin)=>new Request(origin+'/auth/recovery',{
  method:'POST',headers:{origin:from,'Content-Type':'application/json'},body:JSON.stringify({action,...extra})
});
const url=(code='valid',extra='')=>new Request(origin+'/auth/callback?next=/reset-password&code='+code+extra);
function setup({role='athlete',roles=[role],orgAdmin=false,teamAdmin=false,platform=false,priorMember=null,pendingInvite=false,exchangeType='recovery',email='person@example.test'}={}){
  const id='account-'+role+(orgAdmin?'-org':'')+(teamAdmin?'-team':'');
  const user={id,email,email_confirmed_at:'yes'};
  const session={access_token:'access-'+id,user};
  const cookies=new Map([['sb-test-project-auth-token','normal-token']]);
  const calls=[], writes=[], redirectCookies=[];
  let exchanged=false, recoverySession=null, revoked=false;
  const jar={
    get:name=>cookies.has(name)?{name,value:cookies.get(name)}:undefined,
    getAll:()=>Array.from(cookies,([name,value])=>({name,value})),
    set:(name,value,opts)=>{
      if(name.startsWith('rr-recovery')){assert.equal(opts.path,'/auth');assert.equal(opts.httpOnly,true);assert.equal(opts.secure,true)}
      if(opts?.maxAge===0)cookies.delete(name);else cookies.set(name,value);
    }
  };
  const makeClient=opts=>{
    assert.equal(opts.cookieOptions.name,'rr-recovery-auth');
    assert(!opts.cookies.getAll().some(c=>c.name.startsWith('sb-')));
    return {auth:{
      resetPasswordForEmail:async(email,options)=>{
        calls.push(['reset',email,options.redirectTo]);
        opts.cookies.setAll([{name:'rr-recovery-auth-code-verifier',value:'test-verifier/recovery',options:{}}]);
        return {error:null};
      },
      exchangeCodeForSession:async code=>{
        calls.push(['exchange',code]);
        if(code!=='valid'||exchanged)return {data:{session:null,user:null,redirectType:null},error:{code:'invalid_grant'}};
        exchanged=true;recoverySession=session;
        opts.cookies.setAll([{name:'rr-recovery-auth',value:'test-recovery-session',options:{}}]);
        return {data:{session,user,redirectType:exchangeType},error:null};
      },
      getSession:async()=>({data:{session:cookies.has('rr-recovery-auth')?recoverySession:null},error:null}),
      getUser:async access=>({data:{user:!revoked && access===session.access_token?user:null},error:null}),
      updateUser:async({password})=>{calls.push(['update',id]);assert.equal(password,'new-secure-password');return {data:{user},error:null}},
      signOut:async({scope})=>{calls.push(['signOut',scope,id]);revoked=true;return {error:null}}
    }};
  };
  function query(table,kind){
    const filters={};const q={
      select:()=>q,eq:(k,v)=>{filters[k]=v;return q},ilike:()=>q,limit:()=>q,
      insert:()=>{writes.push('insert:'+table);return q},update:()=>{writes.push('update:'+table);return q},upsert:()=>{writes.push('upsert:'+table);return q},
      single:async()=>({data:table==='profiles'?{app_role:role,profile_completed_at:'yes',registration_status:'active'}:null,error:null}),
      maybeSingle:async()=>({data:table==='organization_members'?priorMember:table==='platform_roles'&&platform?{role:'super_owner'}:table==='athlete_profiles'?{user_id:id}:null,error:null}),
      then:(resolve,reject)=>Promise.resolve({data:table==='user_roles'?roles.map(role=>({role})):table==='organization_members'&&orgAdmin?[{organization_id:'org'}]:table==='organization_staff_invites'&&pendingInvite?[{id:'invite',email,organization_id:'org',role:'admin',organization_view_access:true}]:[],error:null}).then(resolve,reject)
    };return q;
  }
  const normalClient={auth:{getUser:async()=>({data:{user},error:null}),exchangeCodeForSession:async()=>{throw new Error('normal OAuth exchange must not run for recovery')}},from:t=>query(t,'normal'),rpc:async()=>({data:true,error:null})};
  const admin={from:t=>query(t,'admin')};
  globalThis.fixture={makeClient,jar,cookies,calls,writes,redirectCookies,normalClient,admin,user,session};
  return fixture;
}
async function recoveryForRole(f,expected,view){
  const start=await route.POST(req('request',{email:f.user.email.toUpperCase()}));
  assert.equal(start.status,200);assert.match(start.body.message,/If an account exists/);
  assert.equal((await route.GET(new Request(origin+'/auth/recovery'))).status,401);
  const redeem=await callback.GET(url());
  assert.equal(redeem.location,origin+'/reset-password');
  assert.equal(f.writes.length,0);
  assert.equal((await route.GET(new Request(origin+'/auth/recovery'))).body.ready,true);
  const change=await route.POST(req('update',{password:'new-secure-password',confirm:'new-secure-password'}));
  assert.equal(change.body.updated,true);
  assert.equal(f.calls.filter(c=>c[0]==='update').length,1);
  assert.deepEqual(f.calls.find(c=>c[0]==='update'),['update',f.user.id]);
  assert.deepEqual(f.calls.find(c=>c[0]==='signOut'),['signOut','global',f.user.id]);
  assert(!f.cookies.has('sb-test-project-auth-token'));
  assert.equal(f.writes.length,0);
  assert.equal((await route.POST(req('update',{password:'new-secure-password',confirm:'new-secure-password'}))).status,401);
  assert.match((await callback.GET(url())).location,/error=invalid_link/);
  // A fresh normal sign-in runs the existing role resolver with the same identity.
  const normal=await callback.GET(new Request(origin+'/auth/callback',view?{headers:{cookie:'rr-active-view='+view}}:undefined));
  assert.equal(normal.location,origin+expected);
  assert.equal(f.writes.length,0);
}
await recoveryForRole(setup({role:'advisor',roles:['advisor','admin'],orgAdmin:true}),'/organization','admin');
await recoveryForRole(setup({role:'admin',roles:['advisor','admin'],orgAdmin:true}),'/organization');
await recoveryForRole(setup({role:'admin',roles:['advisor','admin'],teamAdmin:true}),'/advisors','admin');
await recoveryForRole(setup({role:'advisor'}),'/advisors');
await recoveryForRole(setup({role:'parent'}),'/parent');
await recoveryForRole(setup({role:'athlete'}),'/dashboard');
await recoveryForRole(setup({role:'parent',roles:['parent','advisor','admin'],platform:true}),'/platform-admin');
console.log('Seven role/login combinations: same identity, update only, cleared session, replay rejection, ordinary role routing.');
let f=setup({priorMember:{status:'revoked'},pendingInvite:true,role:'advisor'});
await recoveryForRole(f,'/advisors');
assert.equal(f.writes.length,0,'legacy pending email invitation cannot resurrect revoked membership');
f=setup({priorMember:{status:'suspended'},pendingInvite:true,role:'advisor'});
await recoveryForRole(f,'/advisors');
assert.equal(f.writes.length,0);
f=setup({exchangeType:'oauth'});
await route.POST(req('request',{email:f.user.email}));
assert.match((await callback.GET(url())).location,/invalid_link/);
assert.equal((await route.GET(new Request(origin+'/auth/recovery'))).status,401);
f=setup(); await route.POST(req('request',{email:f.user.email}));
assert.match((await callback.GET(url('expired'))).location,/invalid_link/);
assert.equal((await route.GET(new Request(origin+'/auth/recovery'))).status,401);
f=setup(); await route.POST(req('request',{email:'other@example.test'}));
assert.match((await callback.GET(url())).location,/invalid_link/);
f=setup();
assert.match((await callback.GET(url())).location,/invalid_link/);
assert.equal((await route.POST(req('request',{email:'bad-address'}))).status,400);
assert.equal((await route.POST(req('request',{email:f.user.email},'https://other.test'))).status,403);
assert.equal((await route.POST(req('update',{password:'new-secure-password',confirm:'wrong'}))).status,400);
assert.equal(f.calls.length,0);
f=setup(); await route.POST(req('request',{email:f.user.email}));await callback.GET(url());
f.cookies.set(proof.GRANT_COOKIE,f.cookies.get(proof.GRANT_COOKIE)+'bad');
assert.equal((await route.POST(req('update',{password:'new-secure-password',confirm:'new-secure-password'}))).status,401);
assert.equal(f.calls.filter(c=>c[0]==='update').length,0);
f=setup(); await route.POST(req('request',{email:f.user.email}));
f.cookies.set(proof.REQUEST_COOKIE,proof.requestProof(f.user.email,key,Date.now()-proof.REQUEST_TTL*1000-1));
assert.match((await callback.GET(url())).location,/invalid_link/);
assert.equal(f.calls.filter(c=>c[0]==='exchange').length,0);
f=setup(); await route.POST(req('request',{email:f.user.email})); await callback.GET(url());
f.cookies.set(proof.GRANT_COOKIE,proof.grantProof(f.user.id,f.session.access_token,key,Date.now()-proof.GRANT_TTL*1000-1));
assert.equal((await route.GET(new Request(origin+'/auth/recovery'))).status,401);
assert.equal((await route.POST(req('update',{password:'new-secure-password',confirm:'new-secure-password'}))).status,401);
assert.equal(f.calls.filter(c=>c[0]==='update').length,0);
assert.match(read('app/reset-password/page.tsx'),/Request a new reset link/);
assert.doesNotMatch(read('app/reset-password/page.tsx'),/\.auth\.(getSession|updateUser)/);
assert.match(read('app/login/page.tsx'),/requestPasswordReset\(cleanEmail\)/);
assert.match(read('app/forgot-password/page.tsx'),/requestPasswordReset\(email\)/);
console.log('Expiry, tampered proof, ordinary OAuth, wrong email, no request, cross-origin request, password mismatch, revoked/suspended membership, and resend UI checks passed.');
