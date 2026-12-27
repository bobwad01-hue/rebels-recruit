import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
const load = path=>stripTypeScriptTypes(readFileSync(new URL("../"+path,import.meta.url),"utf8"));
const url=source=>"data:text/javascript;base64,"+Buffer.from(source).toString("base64");
const helper=url(load("lib/staff-invitation-teams.ts"));
const route=async path=>import(url(load(path)
 .replace(/import\s*\{\s*NextRequest\s*,\s*NextResponse\s*\}\s*from\s*["']next\/server["'];/,'const NextResponse={json:(body,options={})=>({body,status:options.status||200,cookies:{set(){}}})};')
 .replace(/import\s*\{\s*createClient\s*\}\s*from\s*["']@\/lib\/supabase-server["'];/,'const createClient=()=>globalThis.__inviteHarness.client;')
 .replace(/import\s*\{\s*createAdminClient\s*\}\s*from\s*["']@\/lib\/supabase-admin["'];/,'const createAdminClient=()=>globalThis.__inviteHarness.admin;')
 .replace(/import\s*\{\s*setScopedRole\s*\}\s*from\s*["']@\/lib\/access-role-grants["'];/,'const setScopedRole=(_admin,grant)=>globalThis.__inviteHarness.grants.push(grant);')
 .replaceAll('"@/lib/staff-invitation-teams"',JSON.stringify(helper))));
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const [org,other,a,b,archived,foreign,applicant,reviewer,teamAdmin,linkId,token,requestId]=Array.from({length:12},(_,i)=>id(i+1));
const rows={
 organization_join_links:[{id:linkId,organization_id:org,team_id:null,role:"advisor_admin",active:true,requires_approval:true,token}],
 organizations:[{id:org,name:"Test organization"}],
 teams:[{id:a,organization_id:org,archived_at:null,name:"A"},{id:b,organization_id:org,archived_at:null,name:"B"},{id:archived,organization_id:org,archived_at:"yesterday",name:"Archived"},{id:foreign,organization_id:other,archived_at:null,name:"Other"}],
 profiles:[{id:applicant,app_role:"advisor"}],
 organization_members:[{id:id(14),organization_id:org,user_id:reviewer,role:"admin",status:"active"}],
 organization_join_requests:[],platform_roles:[],team_user_roles:[{team_id:a,user_id:teamAdmin,role:"admin",status:"active"}],notifications:[]
};
let currentUser=applicant;const grants=[];
class Query{
 constructor(table){this.table=table;this.filters=[];this.op="read";}
 select(){return this;}
 eq(k,v){this.filters.push(r=>r[k]===v);return this;}
 is(k,v){return this.eq(k,v);}
 in(k,vs){this.filters.push(r=>vs.includes(r[k]));return this;}
 order(){return this;}
 upsert(v){this.op="upsert";this.value=v;return this;}
 insert(v){this.op="insert";this.value=v;return this;}
 update(v){this.op="update";this.value=v;return this;}
 result(single=false){
  let rs=rows[this.table]||[];
  const match=r=>this.filters.every(f=>f(r));
  if(this.op==="insert"||this.op==="upsert"){
    const records=Array.isArray(this.value)?this.value:[this.value];
    for(const r of records){if(this.table==="organization_join_requests")r.id=requestId;rs.push(r);}
    return {data:single?records[0]:records,error:null};
  }
  if(this.op==="update"){for(const r of rs.filter(match))Object.assign(r,this.value);}
  rs=rs.filter(match);return {data:single?rs[0]||null:rs,error:null};
 }
 maybeSingle(){return Promise.resolve(this.result(true));}
 then(ok,err){return Promise.resolve(this.result()).then(ok,err);}
}
globalThis.__inviteHarness={grants,admin:{from:t=>new Query(t)},client:{auth:{getUser:async()=>({data:{user:currentUser?{id:currentUser,email_confirmed_at:"yes"}:null}})}}};
const join=await route("app/api/join/route.ts");
const review=await route("app/api/organization/access/route.ts");
const req=(body,reviewMode=false)=>({json:async()=>body,nextUrl:{searchParams:new URLSearchParams(reviewMode?{organizationId:org}:{token}),protocol:"https:"}});
let response=await join.GET(req({}));assert.equal(response.status,200);assert.deepEqual(response.body.advisorTeams.map(t=>t.id),[a,b]);
currentUser=null;response=await join.GET(req({}));assert.deepEqual(response.body.advisorTeams,[]);
response=await join.POST(req({token,advisorTeamIds:[a]}));assert.equal(response.status,401);
currentUser=applicant;
for(const team of [archived,foreign]){response=await join.POST(req({token,advisorTeamIds:[team]}));assert.equal(response.status,400);assert.equal(rows.organization_join_requests.length,0);}
response=await join.POST(req({token,advisorTeamIds:[a,b,a]}));assert.equal(response.status,200);assert.deepEqual(rows.organization_join_requests[0].advisor_team_ids,[a,b]);assert.equal(rows.organization_join_requests[0].status,"pending");
assert.equal(grants.length,0);
response=await join.POST(req({token,advisorTeamIds:[b]}));assert.equal(rows.organization_join_requests.length,1);assert.deepEqual(rows.organization_join_requests[0].advisor_team_ids,[a,b]);
currentUser=teamAdmin;response=await review.POST(req({action:"review",requestId,decision:"approved"},true));assert.equal(response.status,403);
currentUser=reviewer;response=await review.POST(req({action:"review",requestId,decision:"approved",advisorTeamIds:[foreign]},true));assert.equal(response.status,400);assert.equal(grants.length,0);
rows.teams[1].archived_at="now";response=await review.POST(req({action:"review",requestId,decision:"approved"},true));assert.equal(response.status,409);assert.equal(grants.length,0);
response=await review.POST(req({action:"review",requestId,decision:"approved",advisorTeamIds:[a]},true));assert.equal(response.status,200);assert.equal(grants.length,3);
assert.deepEqual(grants.map(g=>[g.role,g.organizationId||g.teamId]),[["advisor",org],["admin",org],["advisor",a]]);
assert.equal(rows.organization_join_requests[0].status,"approved");assert.deepEqual(rows.organization_join_requests[0].advisor_team_ids,[a,b]);assert.deepEqual(rows.organization_join_requests[0].approved_advisor_team_ids,[a]);
console.log("Staff invitation API mock passed: authenticated team list, foreign/archived rejection, pending access, duplicate request, reviewer authorization, and approval subset.");
