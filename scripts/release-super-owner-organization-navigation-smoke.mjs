import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const dataUrl=s=>"data:text/javascript;base64,"+Buffer.from(s).toString("base64");
const helper=dataUrl(stripTypeScriptTypes(read("lib/platform-organization-navigation.ts")));
const {organizationSetupHref,PLATFORM_ORGANIZATION_MANAGE_PATH}=await import(helper);
const newUrl=organizationSetupHref("kc-rebels","requests",true);
assert.equal(newUrl,PLATFORM_ORGANIZATION_MANAGE_PATH+"?organizationId=kc-rebels&section=requests");
assert.equal(organizationSetupHref("kc-rebels",undefined,false),"/organization/setup?organizationId=kc-rebels");
let scenario={};
const query=(result)=>({select(){return this},eq(){return this},maybeSingle:async()=>result});
globalThis.__ownerRouteHarness={
 client:{auth:{getUser:async()=>({data:{user:scenario.user===false?null:{id:"actor"}}})},
 rpc:()=>query({data:{app_role:scenario.primary||"advisor",registration_status:scenario.registration||"active",account_status:scenario.status||"active"},error:null}),
 from(table){if(table==="platform_roles")return query({data:scenario.owner?{role:"super_owner"}:null,error:scenario.platformError?{message:"unavailable"}:null});if(table==="user_roles")return query({data:{role:scenario.preferred},error:null});if(table==="athlete_profiles")return query({data:{user_id:"actor"},error:null});throw Error(table);}},
 response:{next:()=>({kind:"next",cookies:{set(){throw Error("Unexpected role cookie change")}}}),redirect:url=>({kind:"redirect",url:String(url)}),json:(body,options)=>({kind:"json",body,status:options.status})}
};
const source=stripTypeScriptTypes(read("middleware.ts"))
 .replace(/import\s*\{PLATFORM_ORGANIZATION_MANAGE_PATH,isLegacyPlatformOrganizationLink\}\s*from\s*'@\/lib\/platform-organization-navigation';/,"import {PLATFORM_ORGANIZATION_MANAGE_PATH,isLegacyPlatformOrganizationLink} from "+JSON.stringify(helper)+";")
 .replace(/import\s*\{createServerClient\}\s*from\s*'@supabase\/ssr';/,"const createServerClient=()=>globalThis.__ownerRouteHarness.client;")
 .replace(/import\s*\{NextResponse\s*,?\s*\}\s*from\s*'next\/server';/,"const NextResponse=globalThis.__ownerRouteHarness.response;");
const {middleware}=await import(dataUrl(source));
async function route(path,opts){
 scenario=opts;const url=new URL(path,"https://www.rltnl.com");url.clone=()=>new URL(url);
 return middleware({nextUrl:url,url:String(url),method:"GET",cookies:{getAll:()=>[],get:key=>key==="rr-active-view"&&opts.preferred?{value:opts.preferred}:undefined}});
}
for(const preferred of ["parent","athlete","advisor","admin"]) assert.equal((await route(newUrl,{owner:true,preferred})).kind,"next");
const old="/organization/setup?organizationId=kc-rebels&section=requests";
assert.equal((await route(old,{owner:true,preferred:"parent"})).url,"https://www.rltnl.com"+newUrl);
assert.equal((await route(old,{owner:false,preferred:"parent"})).url,"https://www.rltnl.com/parent");
assert.equal((await route(newUrl,{owner:false,preferred:"parent"})).url,"https://www.rltnl.com/auth/callback");
assert.equal((await route(newUrl,{owner:true,preferred:"parent",status:"suspended"})).url,"https://www.rltnl.com/account-suspended");
assert.equal((await route(newUrl,{owner:true,preferred:"parent",registration:"pending_invite"})).url,"https://www.rltnl.com/invitation-required");
assert.equal((await route(newUrl,{owner:true,preferred:"parent",platformError:true})).url,"https://www.rltnl.com/service-unavailable");
assert.equal((await route(newUrl,{user:false})).url,"https://www.rltnl.com/login");
assert.equal((await route("/parent",{owner:true,preferred:"parent"})).kind,"next");
assert.equal((await route("/organization/setup",{owner:true,preferred:"parent"})).url,"https://www.rltnl.com/parent");
assert.equal((await route("/organization/setup?previewRole=admin&organizationId=kc-rebels",{owner:true,preferred:"parent"})).kind,"next");
assert.equal((await route("/organization/setup",{owner:false,preferred:"admin"})).kind,"next");
assert.ok(read("app/platform-admin/organizations/page.tsx").includes("organizationSetupHref(org.id,undefined,true)"));
assert.ok(read("app/organization/setup/page.tsx").includes("organizationSetupHref(id,params.has(\"section\")?section:undefined,ownerManagement)"));
assert.ok(read("components/AppShell.tsx").includes("platformContext=superOwner&&path.startsWith('/platform-admin')"));
console.log("Super Owner route smoke passed: verified role, saved parent view, legacy link, organization scope, suspension, pending registration and personal role preservation.");
