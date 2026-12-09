import Link from 'next/link';
import {redirect} from 'next/navigation';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import {PageFrame,StatePanel} from '@/components/ProductUI';
import ParentOfferReview from '@/components/ParentOfferReview';
import ParentConnectionsNav from '@/components/ParentConnectionsNav';
import {offerStageWithoutRecord} from '@/lib/offer-review';
import OfferCompareGrid from '@/components/OfferCompareGrid';
import {loadParentRecruitingPlan} from '@/lib/load-own-recruiting-plan';
import {createClient} from '@/lib/supabase-server';
import {createAdminClient} from '@/lib/supabase-admin';
import {localCalendarDay} from '@/lib/recruiting-planning';
import {addPreviewToHref} from '@/lib/owner-preview';
export const dynamic='force-dynamic';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function Unavailable({error=false}:{error?:boolean}){return <AppShell><PageFrame size="6xl"><StatePanel tone="error" title={error?'Offer information unavailable':'Offer access unavailable'} description={error?'Refresh to try again. No offer data could be confirmed.':'An active Parent / Guardian connection is required.'} action={<Link href="/parent" className="btn">Parent Home</Link>}/></PageFrame></AppShell>}
export default async function ParentOffers({searchParams}:{searchParams:Promise<{athlete?:string;view?:string;previewRole?:string;previewAthlete?:string}>}){
 const sp=await searchParams,c=await createClient();
 const {data:{user}}=await c.auth.getUser();if(!user)redirect('/login');
 const isPreview=sp.previewRole==='parent';
 const athleteId=isPreview?sp.previewAthlete:sp.athlete;
 if(typeof athleteId!=='string'||!uuid.test(athleteId))return <Unavailable/>;
 // Authorize the exact requested athlete before any privileged reads.
 if(isPreview){
  const {data:owner,error}=await c.from('platform_roles').select('role').eq('user_id',user.id).eq('role','super_owner').maybeSingle();if(error||!owner)return <Unavailable/>;
  const {data:target,error:targetError}=await c.from('user_roles').select('role').eq('user_id',athleteId).eq('role','athlete').maybeSingle();if(targetError||!target)return <Unavailable/>;
 }else{
  const {data:access,error}=await c.from('parent_guardian_access').select('id').eq('parent_user_id',user.id).eq('athlete_user_id',athleteId).eq('status','active').maybeSingle();if(error||!access)return <Unavailable/>;
 }
 const admin=createAdminClient();
 const [offers,schools,profile,coachCount,plan]=await Promise.all([
  // Existing owner-only table RLS remains unchanged. This read-only server projection deliberately excludes personal notes.
  admin.from('athlete_school_offers').select('id,college_id,status,offer_date,decision_deadline,tuition_fees,housing_meals,other_costs,academic_aid,athletic_aid,other_grants,entry_method,annual_cost,combined_aid,quoted_balance,quote_basis,student_loans,work_study,additional_annual_expenses,cost_year,offer_type,deadline_kind,cost_scope,aid_conditions,renewal_terms,athletic_opportunity,academic_notes,colleges(id,name,division,state,city,school_type,logo_url,website)').eq('athlete_user_id',athleteId).order('created_at',{ascending:false}),
  c.from('athlete_colleges').select('id,college_id,status,archived_at,colleges(id,name,logo_url,website)').eq('athlete_user_id',athleteId).is('archived_at',null),
  c.from('profiles').select('full_name,timezone').eq('id',athleteId).maybeSingle(),
  c.from('athlete_coaches').select('id',{count:'exact',head:true}).eq('athlete_user_id',athleteId).is('archived_at',null),
  loadParentRecruitingPlan(athleteId,isPreview).catch(()=>null)
 ]);
 if(offers.error||schools.error||profile.error)return <Unavailable error/>;
 const view=sp.view==='deadlines'?'deadlines':sp.view==='recorded'?'recorded':'compare';
 const ph=(href:string)=>{const u=new URL(href,'https://rltnl.com');u.searchParams.set('athlete',athleteId);return addPreviewToHref(u.pathname+u.search+u.hash,{active:isPreview,role:isPreview?'parent':null,athleteId})};
 const name=profile.data?.full_name||'Your athlete';
 const missing=offerStageWithoutRecord(schools.data||[],offers.data||[]);
 const ranks:Record<string,number>={};for(const row of schools.data||[]){const rank=plan?.schoolRanks?.[row.id];if(rank)ranks[row.college_id]=rank;}
 const additionalConsiderations=missing.length?[{title:'Offers needing details',detail:missing.map(r=>(Array.isArray(r.colleges)?r.colleges[0]:r.colleges)?.name||'School').join(' · ')+'. Offer details have not been recorded.'}]:[];
 return <AppShell><PageFrame><PageHeader title="Connections" subtitle={name+"'s school and coach relationships."}/><ParentConnectionsNav view="offers" schoolCount={schools.data?.length||0} coachCount={coachCount.error?null:coachCount.count} hrefFor={ph}/><div className="space-y-3">
 <nav className="flex flex-wrap gap-2" aria-label="Offer review views">{[{id:'recorded',label:'Recorded Offers ('+(offers.data?.length||0)+')'},{id:'compare',label:'Compare Offers'},{id:'deadlines',label:'Decision Timelines'}].map(t=><Link key={t.id} href={ph('/parent/offers?view='+t.id)} aria-current={view===t.id?'page':undefined} className={'btn !min-h-9 '+(view===t.id?'btn-red':'')}>{t.label}</Link>)}</nav>
 {view==='compare'?<OfferCompareGrid key={athleteId} offers={offers.data||[]} ranks={ranks} athleteId={!isPreview?athleteId:undefined} parentView additionalConsiderations={additionalConsiderations}/>:<ParentOfferReview offers={offers.data||[]} schools={schools.data||[]} ranks={ranks} today={localCalendarDay(profile.data?.timezone||'America/Chicago')} view={view} athleteId={athleteId} showDocuments={!isPreview}/>} 
 </div></PageFrame></AppShell>
}
