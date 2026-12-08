import Link from 'next/link';
import type {ReactNode} from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import {AthleteAvatar} from '@/components/RebelsRecruitUI';
import AdvisorInvitationActions from '@/app/dashboard/AdvisorInvitationActions';
import FamilyAccessSection from './FamilyAccessSection';
import AdvisorAccessActions from './AdvisorAccessActions';
import {createClient} from '@/lib/supabase-server';
import {createAdminClient} from '@/lib/supabase-admin';
import {athleteCalendarContext} from '@/lib/calendar-subscriptions';
import {UserPlus,UsersRound,AlertTriangle,Building2,ChevronDown,ShieldCheck,History,CheckCircle2,Clock3,ArrowUpRight} from 'lucide-react';

export const dynamic='force-dynamic';
type Connection={id:string;personId:string;kind:'family'|'advisor';status:string;relationship:string;organizationId?:string|null;date?:string|null};
type Person={id:string;full_name?:string|null;email?:string|null;avatar_url?:string|null};
type Organization={id:string;name:string};
type Team={id:string;name:string;organization_id:string};
const byName=(a:Connection,b:Connection,people:Map<string,Person>)=>(people.get(a.personId)?.full_name||people.get(a.personId)?.email||'').localeCompare(people.get(b.personId)?.full_name||people.get(b.personId)?.email||'');
const displayDate=(v?:string|null)=>{if(!v)return '';const d=new Date(v);return Number.isNaN(d.getTime())?'':new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(d)};
const statusName=(s:string)=>({active:'Active',pending:'Pending approval',declined:'Declined',revoked:'Revoked'} as Record<string,string>)[s]||'Inactive';
function Warning({children}:{children:ReactNode}){return <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 flex items-start gap-2"><AlertTriangle size={17} className="shrink-0 mt-0.5"/><div>{children}</div></div>}
function Heading({title,description,icon}:{title:string;description:string;icon:ReactNode}){return <div className="flex items-start gap-2.5"><span className="text-slate-600 mt-1 shrink-0">{icon}</span><div><h2 className="font-black text-lg">{title}</h2><p className="text-sm text-slate-600 mt-0.5">{description}</p></div></div>}
function Disclosure({title,children,icon}:{title:string;children:ReactNode;icon?:ReactNode}){return <details className="group rounded-xl border border-slate-200 bg-white"><summary className="flex items-center gap-2 px-4 py-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-sm font-bold">{icon}<span className="flex-1">{title}</span><ChevronDown size={16} aria-hidden="true" className="shrink-0 text-slate-500 group-open:rotate-180"/></summary><div className="px-4 pb-4 space-y-2 text-sm text-slate-600">{children}</div></details>}
function AccessDescription({kind}:{kind:Connection['kind']}){
 return kind==='family'?<><p className="font-bold text-slate-900">Full Parent / Guardian Access</p><p>Approved parents and guardians have recruiting visibility, including schools, connections, Game Plan, Journey, events and recorded offer information. They can help with recruiting-history imports and school feedback where supported. Coach communication and recruiting decisions remain yours.</p><p className="font-semibold text-slate-800">Private offer documents must be shared individually with an active parent or guardian. Personal offer notes are not included in the parent offer comparison.</p></>:<><p className="font-bold text-slate-900">Recruiting Advisor Access</p><p>Approved advisors can review recruiting progress, target schools, connections, events and tracked recruiting emails, including saved message content and coach replies. They can provide guidance and feedback.</p><p>Advisor approval does not give access to private offer documents. Organization and team permissions are separate from your individual advisor connection.</p></>
}
function Member({connection:r,person,organization,children}:{connection:Connection;person?:Person;organization?:string;children?:ReactNode}){
 const title=person?.full_name?.trim()||person?.email|| (r.kind==='family'?'Parent / Guardian':'Advisor name unavailable');
 return <article className="card p-4 sm:p-5 space-y-3 min-w-0"><div className="flex items-start gap-3"><AthleteAvatar name={title} src={person?.avatar_url||null} size="lg"/><div className="flex-1 min-w-0"><h3 className="font-black break-words">{title}</h3><p className="text-sm text-slate-600 break-words">{r.relationship}{r.kind==='advisor'?(organization?' · '+organization:r.organizationId?' · Organization name unavailable':' · Independent advisor'):''}</p>{person?.email&&person.email!==title&&<p className="text-xs text-slate-500 mt-1 break-all">{person.email}</p>}</div><span className={'inline-flex items-center gap-1 text-xs font-semibold shrink-0 '+(r.status==='active'?'text-green-700':r.status==='pending'?'text-amber-800':'text-slate-500')}>{r.status==='active'?<CheckCircle2 size={14}/>:r.status==='pending'?<Clock3 size={14}/>:null}{statusName(r.status)}</span></div>{children}</article>
}
async function loadMembership(userId:string,admin:ReturnType<typeof createAdminClient>){
 try{
  const scope=await athleteCalendarContext(userId);
  const [orgs,teams]=await Promise.all([
   scope.organizationIds.length?admin.from('organizations').select('id,name').in('id',scope.organizationIds):Promise.resolve({data:[],error:null}),
   scope.teamIds.length?admin.from('teams').select('id,name,organization_id').in('id',scope.teamIds).is('archived_at',null):Promise.resolve({data:[],error:null})
  ]);
  if(orgs.error||teams.error)throw Error('Membership data unavailable');
  return {organizations:(orgs.data||[]) as Organization[],teams:(teams.data||[]) as Team[],error:false};
 }catch{return {organizations:[] as Organization[],teams:[] as Team[],error:true}}
}
export default async function ManageAccessPage(){
 const c=await createClient();
 const {data:{user},error:authError}=await c.auth.getUser();
 if(authError||!user)return <AppShell><main className="max-w-5xl mx-auto px-4 sm:px-6 py-6"><PageHeader title="Support Team" subtitle="Manage the people who support your recruiting journey."/><Warning>We could not verify your account. Sign in again or refresh the page. No permissions have been changed.</Warning></main></AppShell>;
 const admin=createAdminClient();
 // Scope relationship reads to the signed-in athlete before looking up member profiles.
 const [family,advisors,membership]=await Promise.all([
  c.from('parent_guardian_access').select('id,parent_user_id,status,relationship_type,created_at,updated_at').eq('athlete_user_id',user.id),
  c.from('athlete_advisor_assignments').select('id,advisor_user_id,relationship_type,organization_id,invited_at,responded_at,status').eq('athlete_user_id',user.id),
  loadMembership(user.id,admin)
 ]);
 const connections:Connection[]=[
  ...(family.error?[]:family.data||[]).map((r:any)=>({id:r.id,personId:r.parent_user_id,kind:'family' as const,status:r.status,relationship:r.relationship_type==='guardian'?'Guardian':r.relationship_type==='parent'?'Parent':'Parent / Guardian',date:r.status==='pending'?r.created_at:r.updated_at})),
  ...(advisors.error?[]:advisors.data||[]).map((r:any)=>({id:r.id,personId:r.advisor_user_id,kind:'advisor' as const,status:r.status,relationship:r.relationship_type||'Recruiting Advisor',organizationId:r.organization_id,date:r.status==='pending'?r.invited_at:r.responded_at}))
 ];
 const ids=[...new Set(connections.map(r=>r.personId))];
 const advisorOrgIds=[...new Set(connections.filter(r=>r.kind==='advisor').map(r=>r.organizationId).filter((v):v is string=>Boolean(v)))];
 const [profiles,advisorOrgs]=await Promise.all([
  ids.length?admin.from('profiles').select('id,full_name,email,avatar_url').in('id',ids):Promise.resolve({data:[],error:null}),
  advisorOrgIds.length?admin.from('organizations').select('id,name').in('id',advisorOrgIds):Promise.resolve({data:[],error:null})
 ]);
 const people=new Map<string,Person>((profiles.error?[]:profiles.data||[]).map((p:any)=>[p.id,p]));
 const organizations=new Map<string,string>([...membership.organizations,...(advisorOrgs.error?[]:advisorOrgs.data||[])].map((o:any)=>[o.id,o.name]));
 const active=(kind:Connection['kind'])=>connections.filter(r=>r.kind===kind&&r.status==='active').sort((a,b)=>byName(a,b,people));
 const pending=connections.filter(r=>r.status==='pending').sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 const history=connections.filter(r=>r.status==='revoked'||r.status==='declined').sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 function card(r:Connection){
  const person=people.get(r.personId),identified=Boolean(person?.full_name?.trim()),label=person?.full_name?.trim()||person?.email|| (r.kind==='family'?'this parent or guardian':'this advisor');
  return <Member key={r.kind+':'+r.id} connection={r} person={person} organization={r.organizationId?organizations.get(r.organizationId):undefined}>
   {r.status==='pending'?<><p className="text-sm text-slate-600">{r.kind==='family'?'Wants to connect as your parent or guardian, with full recruiting visibility.':'Wants to advise your recruiting journey, including access to tracked coach email content.'}{displayDate(r.date)?' Requested '+displayDate(r.date)+'.':''}</p><Disclosure title="View Access"><AccessDescription kind={r.kind}/></Disclosure>{!identified&&<p className="text-xs text-amber-800">We could not confirm this person's name. Refresh before approving.</p>}<div className="flex flex-wrap justify-end gap-2">{r.kind==='family'?<FamilyAccessSection id={r.id} status={r.status} name={label} canApprove={identified}/>:<AdvisorInvitationActions id={r.id} canAccept={identified}/>}</div></>:r.status==='active'?<><Disclosure title="View Access" icon={<ShieldCheck size={16}/>}><AccessDescription kind={r.kind}/></Disclosure><div className="flex justify-end">{r.kind==='family'?<FamilyAccessSection id={r.id} status={r.status} name={label} canApprove={identified}/>:<AdvisorAccessActions id={r.id} name={label}/>}</div></>:<><p className="text-xs text-slate-500">{displayDate(r.date)?'Last recorded status date: '+displayDate(r.date):'Status date unavailable'}. {r.kind==='advisor'?'A new advisor request requires your approval.':'Only you can restore this family connection.'}</p>{r.kind==='family'&&<div className="flex justify-end"><FamilyAccessSection id={r.id} status={r.status} name={label} canApprove={identified}/></div>}</>}
  </Member>
 }
 return <AppShell><main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-7"><PageHeader title="Support Team" subtitle="Manage the people who support your recruiting journey."/>
 {(profiles.error||advisorOrgs.error)&&<Warning>Some member names or organization details are temporarily unavailable. Your connections have not been changed.</Warning>}
 {(family.error||advisors.error)&&<Warning>Some family or advisor connections could not be loaded. This does not mean there are no requests or connections. Refresh to try again.</Warning>}
 {pending.length>0&&<section className="space-y-3"><Heading title="Pending Requests" description="Review people who want to join your support team." icon={<UserPlus size={20}/>}/><div className="space-y-3">{pending.map(card)}</div></section>}
 <section className="space-y-3"><Heading title="My Organization & Team" description="Your current club and team memberships." icon={<Building2 size={20}/>}/><div className="card p-4 sm:p-5 space-y-3">
 {membership.error?<Warning>Your organization and team memberships could not be verified.</Warning>:membership.organizations.length?membership.organizations.map(o=><div key={o.id} className="flex items-start gap-3 border-b border-slate-100 last:border-b-0 pb-3 last:pb-0"><div className="h-11 w-11 rounded-lg bg-slate-100 flex items-center justify-center shrink-0"><Building2 size={22}/></div><div className="min-w-0 flex-1"><p className="font-black break-words">{o.name}</p><p className="text-sm text-slate-600">{membership.teams.filter(t=>t.organization_id===o.id).map(t=>t.name).join(' · ')||'No active team assignment recorded'}</p></div><span className="text-xs text-green-700 font-semibold flex gap-1 items-center"><CheckCircle2 size={14}/>Active</span></div>):<p className="text-sm text-slate-600">No active organization or team membership yet. You can request access to your club or team.</p>}
 <div className="border-t pt-3"><Link href="/access-requests" className="btn inline-flex items-center gap-2">Manage Organization Access <ArrowUpRight size={14}/></Link></div></div></section>
 <section className="space-y-3"><Heading title="My Parents & Guardians" description="Approved family members helping with your recruiting journey." icon={<UsersRound size={20}/>}/>{family.error?<Warning>Family access is temporarily unavailable.</Warning>:active('family').length?<div className="grid gap-3 sm:grid-cols-2">{active('family').map(card)}</div>:<div className="card p-4 text-sm text-slate-600">No approved parents or guardians yet. They can request access using your RLTNL account email, and you can confirm their relationship here.</div>}</section>
 <section className="space-y-3"><Heading title="My Recruiting Advisors" description="People you have approved to help guide your recruiting." icon={<UsersRound size={20}/>}/>{advisors.error?<Warning>Advisor access is temporarily unavailable.</Warning>:active('advisor').length?<div className="grid gap-3 sm:grid-cols-2">{active('advisor').map(card)}</div>:<div className="card p-4 text-sm text-slate-600">No approved advisors yet. Your coach or recruiting advisor can request access, which you review here.</div>}</section>
 {!pending.length&&!family.error&&!advisors.error&&<p className="text-sm text-slate-500 flex items-center gap-2"><CheckCircle2 size={16} className="text-slate-400"/>No pending support team requests.</p>}
 <section className="space-y-3"><Disclosure title="Connection History" icon={<History size={17}/>}><p>Previously declined or revoked connections and their last recorded status. This is not a complete activity log.</p>{history.length?<div className="space-y-3">{history.map(card)}</div>:<p>{family.error||advisors.error?'Some connection history is unavailable.':'No declined or revoked connections.'}</p>}</Disclosure>
 <Disclosure title="Access & Privacy" icon={<ShieldCheck size={17}/>}><p className="font-bold text-slate-900">You control your individual Support Team connections.</p><p>Parent / Guardian approval grants full recruiting visibility, subject to private-content exceptions. Advisors have the standard approved advisor permissions. Individual role permissions are not configurable.</p><p>You can revoke individual connections. Organization and team membership and staff permissions are managed separately. Revocation does not erase information someone has already downloaded or retained.</p><p>Offer documents are private unless shared individually with an active parent or guardian. You can manage document sharing in <Link href="/offers" className="font-semibold text-red-700 hover:underline">My Offers</Link>.</p></Disclosure></section>
 </main></AppShell>;
}
