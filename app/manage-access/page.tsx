import Link from 'next/link';
import type {ReactNode} from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import {AthleteAvatar} from '@/components/RebelsRecruitUI';
import AdvisorInvitationActions from '@/app/dashboard/AdvisorInvitationActions';
import FamilyAccessSection from './FamilyAccessSection';
import AdvisorAccessActions from './AdvisorAccessActions';
import SupportWorkspace from './SupportWorkspace';
import {MemberControls,AccessModal} from './MemberControls';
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
function Heading({title,description,icon}:{title:string;description:string;icon:ReactNode}){return <div className="flex items-start gap-2.5"><span className="text-slate-600 mt-1 shrink-0">{icon}</span><div><h2 className="font-black text-lg">{title}</h2>{description&&<p className="text-sm text-slate-600 mt-0.5">{description}</p>}</div></div>}
function Disclosure({title,children,icon}:{title:string;children:ReactNode;icon?:ReactNode}){return <details className="group rounded-xl border border-slate-200 bg-white"><summary className="flex items-center gap-2 px-4 py-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-sm font-bold">{icon}<span className="flex-1">{title}</span><ChevronDown size={16} aria-hidden="true" className="shrink-0 text-slate-500 group-open:rotate-180"/></summary><div className="px-4 pb-4 space-y-2 text-sm text-slate-600">{children}</div></details>}
function AccessDescription({kind}:{kind:Connection['kind']}){
 return kind==='family'?<><p className="font-bold text-slate-900">Full Parent / Guardian Access</p><p>Approved parents and guardians have recruiting visibility, including schools, connections, Game Plan, Journey, events and recorded offer information. They can help with recruiting-history imports and school feedback where supported. Coach communication and recruiting decisions remain yours.</p><p className="font-semibold text-slate-800">Private offer documents must be shared individually with an active parent or guardian. Personal offer notes are not included in the parent offer comparison.</p></>:<><p className="font-bold text-slate-900">Recruiting Advisor Access</p><p>Approved advisors can review recruiting progress, target schools, connections, events and tracked recruiting emails, including saved message content and coach replies. They can provide guidance and feedback.</p><p>Advisor approval does not give access to private offer documents. Organization and team permissions are separate from your individual advisor connection.</p></>
}
function Member({connection:r,person,organization,children}:{connection:Connection;person?:Person;organization?:string;children?:ReactNode}){
 const title=person?.full_name?.trim()||person?.email|| (r.kind==='family'?'Parent / Guardian':'Advisor name unavailable');
 return <article className="card rr-support-member-card p-4 space-y-3 min-w-0 h-full"><div className="flex items-start gap-3"><AthleteAvatar name={title} src={person?.avatar_url||null} size="md"/><div className="flex-1 min-w-0"><h3 className="font-black break-words">{title}</h3><p className="text-sm text-slate-600 break-words">{r.relationship}{r.kind==='advisor'?(organization?' · '+organization:r.organizationId?' · Organization name unavailable':' · Independent advisor'):''}</p></div><span className={'inline-flex items-center gap-1 text-xs font-semibold shrink-0 '+(r.status==='active'?'text-green-700':r.status==='pending'?'text-amber-800':'text-slate-500')}>{r.status==='active'?<CheckCircle2 size={14}/>:r.status==='pending'?<Clock3 size={14}/>:null}{statusName(r.status)}</span></div>{children}</article>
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
 const actorId=user.id;
 const admin=createAdminClient();
 const {data:profile}=await c.from('profiles').select('app_role,account_status,registration_status').eq('id',user.id).maybeSingle();
 if(profile?.app_role!=='athlete'||profile.account_status!=='active'||profile.registration_status!=='active')return <AppShell><main className="max-w-5xl mx-auto px-4 py-6"><PageHeader title="Support Team"/><Warning>A verified athlete account is required to manage this Support Team.</Warning></main></AppShell>;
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
 const [schoolResult,offerResult]=await Promise.all([c.from('athlete_colleges').select('college_id,colleges(id,name)').eq('athlete_user_id',user.id).is('archived_at',null),c.from('athlete_school_offers').select('college_id').eq('athlete_user_id',user.id)]);
 const schools=(schoolResult.error?[]:schoolResult.data||[]).flatMap((row:any)=>{const school=Array.isArray(row.colleges)?row.colleges[0]:row.colleges;return school?.id&&school?.name?[{id:String(school.id),name:String(school.name),offer:!offerResult.error&&(offerResult.data||[]).some(o=>o.college_id===school.id)}]:[]}).sort((a,b)=>a.name.localeCompare(b.name));
 const active=(kind:Connection['kind'])=>connections.filter(r=>r.kind===kind&&r.status==='active').sort((a,b)=>byName(a,b,people));
 const pending=connections.filter(r=>r.status==='pending').sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 const history=connections.filter(r=>r.status==='revoked'||r.status==='declined').sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 function card(r:Connection){
  const person=people.get(r.personId),identified=Boolean(person?.full_name?.trim()),label=person?.full_name?.trim()||person?.email|| (r.kind==='family'?'this parent or guardian':'this advisor');
  return <Member key={r.kind+':'+r.id} connection={r} person={person} organization={r.organizationId?organizations.get(r.organizationId):undefined}>
   {r.status==='pending'?<><p className="text-sm text-slate-600">{r.kind==='family'?'Wants to connect as your parent or guardian, with full recruiting visibility.':'Wants to advise your recruiting journey, including access to tracked coach email content.'}{displayDate(r.date)?' Requested '+displayDate(r.date)+'.':''}</p><AccessModal name={label} email={person?.email}><AccessDescription kind={r.kind}/></AccessModal>{!identified&&<p className="text-xs text-amber-800">We could not confirm this person's name. Refresh before approving.</p>}<div className="flex flex-wrap justify-end gap-2">{r.kind==='family'?<FamilyAccessSection id={r.id} status={r.status} name={label} canApprove={identified}/>:<AdvisorInvitationActions id={r.id} canAccept={identified}/>}</div></>:r.status==='active'?<MemberControls actor={actorId} recipient={r.personId} name={label} email={person?.email} kind={r.kind} schools={schools} access={<AccessDescription kind={r.kind}/>} revoke={r.kind==='family'?<FamilyAccessSection id={r.id} status={r.status} name={label} canApprove={identified}/>:<AdvisorAccessActions id={r.id} name={label}/>}/>:<><p className="text-xs text-slate-500">{displayDate(r.date)?'Last recorded status date: '+displayDate(r.date):'Status date unavailable'}. {r.kind==='advisor'?'A new advisor request requires your approval.':'Only you can restore this family connection.'}</p>{r.kind==='family'&&<div className="flex justify-end"><FamilyAccessSection id={r.id} status={r.status} name={label} canApprove={identified}/></div>}</>}
  </Member>
 }
 return <AppShell><main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
 {(profiles.error||advisorOrgs.error)&&<Warning>Some member names or organization details are temporarily unavailable. Your connections have not been changed.</Warning>}
 {(family.error||advisors.error)&&<Warning>Some family or advisor connections could not be loaded. Refresh to try again.</Warning>}
 <SupportWorkspace pendingCount={pending.length} requests={<section className="space-y-3"><Heading title="Pending Requests" description="" icon={<UserPlus size={20}/>}/>{pending.length?<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{pending.map(card)}</div>:family.error||advisors.error?<Warning>Request status is unavailable.</Warning>:<div className="card rr-support-request-empty p-4 text-sm text-slate-600">No pending support team requests.</div>}</section>} privacy={<div className="space-y-4"><section className="card p-5 space-y-4"><Heading title="Access & Privacy" description="" icon={<ShieldCheck size={20}/>}/><p className="text-sm font-semibold">You control your individual Support Team connections. Individual role permissions are not configurable.</p><div className="grid gap-4 md:grid-cols-2 text-sm text-slate-600"><div className="rounded-xl border p-4 space-y-2"><AccessDescription kind="family"/></div><div className="rounded-xl border p-4 space-y-2"><AccessDescription kind="advisor"/></div></div><p className="text-sm text-slate-600">Organization and team permissions are managed separately. Revoking an individual connection does not erase information already downloaded or retained. Manage individual offer-document sharing in <Link href="/offers" className="font-semibold text-red-700 hover:underline">My Offers</Link>.</p><Link href="/access-requests" className="btn">Manage Organization Access <ArrowUpRight size={14}/></Link></section><section className="space-y-3"><Heading title="Connection History" description="Previously declined or revoked connections and their last recorded status. This is not a complete activity log." icon={<History size={20}/>}/>{history.length?<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{history.map(card)}</div>:<p className="card p-4 text-sm text-slate-600">{family.error||advisors.error?'Some connection history is unavailable.':'No declined or revoked connections.'}</p>}</section></div>}>
 <div className="space-y-6"><section className="space-y-3"><Heading title="My Organization & Team" description="" icon={<Building2 size={20}/>}/>
 {membership.error?<Warning>Your organization and team memberships could not be verified.</Warning>:membership.organizations.length?<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{membership.organizations.map(o=><article key={o.id} className="card p-4 space-y-3 min-w-0"><div className="flex items-start gap-3"><div className="h-10 w-10 rounded-lg bg-slate-100 grid place-items-center shrink-0"><Building2 size={21}/></div><div className="min-w-0 flex-1"><p className="font-black break-words">{o.name}</p><p className="text-sm text-slate-600">{membership.teams.filter(t=>t.organization_id===o.id).map(t=>t.name).join(' · ')||'No active team assignment recorded'}</p></div></div><p className="text-xs font-semibold text-green-700 flex items-center gap-1"><CheckCircle2 size={14}/>Active membership</p><div className="border-t pt-3"><Link href="/access-requests" className="btn !text-xs">Manage Organization Access <ArrowUpRight size={14}/></Link></div></article>)}</div>:<div className="card p-4 text-sm"><p>No active organization or team membership yet.</p><Link href="/access-requests" className="btn mt-3">Manage Organization Access <ArrowUpRight size={14}/></Link></div>}</section>
 <section className="space-y-3"><Heading title="My Parents & Guardians" description="" icon={<UsersRound size={20}/>}/>{family.error?<Warning>Family access is temporarily unavailable.</Warning>:active('family').length?<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{active('family').map(card)}</div>:<div className="card p-4 text-sm text-slate-600">No approved parents or guardians yet.</div>}</section>
 <section className="space-y-3"><Heading title="My Recruiting Advisors" description="" icon={<UsersRound size={20}/>}/>{advisors.error?<Warning>Advisor access is temporarily unavailable.</Warning>:active('advisor').length?<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{active('advisor').map(card)}</div>:<div className="card p-4 text-sm text-slate-600">No approved advisors yet.</div>}</section></div>
 </SupportWorkspace></main></AppShell>;
}
