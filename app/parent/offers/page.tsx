import Link from 'next/link';
import {redirect} from 'next/navigation';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import {PageFrame,StatePanel} from '@/components/ProductUI';
import OfferComparison from '@/components/OfferComparison';
import OfferCompareGrid from '@/components/OfferCompareGrid';
import OfferDocumentAccess from '@/components/OfferDocumentAccess';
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
 const [offers,schools,profile]=await Promise.all([
  // Existing owner-only table RLS remains unchanged. This read-only server projection deliberately excludes personal notes.
  admin.from('athlete_school_offers').select('id,college_id,status,offer_date,decision_deadline,tuition_fees,housing_meals,other_costs,academic_aid,athletic_aid,other_grants,entry_method,annual_cost,combined_aid,quoted_balance,quote_basis,student_loans,work_study,additional_annual_expenses,cost_year,offer_type,deadline_kind,cost_scope,aid_conditions,renewal_terms,athletic_opportunity,academic_notes,colleges(id,name,division,state,city,school_type,logo_url,website)').eq('athlete_user_id',athleteId).order('created_at',{ascending:false}),
  c.from('athlete_colleges').select('id,college_id,status,archived_at,colleges(id,name)').eq('athlete_user_id',athleteId).is('archived_at',null),
  c.from('profiles').select('full_name,timezone').eq('id',athleteId).maybeSingle()
 ]);
 if(offers.error||schools.error||profile.error)return <Unavailable error/>;
 const view=sp.view==='deadlines'?'deadlines':'compare';
 const ph=(href:string)=>{const u=new URL(href,'https://rltnl.com');u.searchParams.set('athlete',athleteId);return addPreviewToHref(u.pathname+u.search+u.hash,{active:isPreview,role:isPreview?'parent':null,athleteId})};
 const name=profile.data?.full_name||'Your athlete';
 return <AppShell><PageFrame size="6xl"><div className="space-y-5">
 <Link href={ph('/parent/goals')} className="text-sm font-semibold text-slate-600 hover:underline">← Game Plan</Link>
 <PageHeader eyebrow="EVALUATE & DECIDE" title={view==='deadlines'?'Decision Timelines':'Compare Offers'} subtitle={name+"'s recorded offer information."}/>
 <div className="flex flex-wrap gap-2" aria-label="Offer review views"><Link href={ph('/parent/offers?view=compare')} aria-current={view==='compare'?'page':undefined} className={`btn ${view==='compare'?'btn-red':''}`}>Compare Offers</Link><Link href={ph('/parent/offers?view=deadlines')} aria-current={view==='deadlines'?'page':undefined} className={`btn ${view==='deadlines'?'btn-red':''}`}>Decision Timelines</Link></div>
 <OfferComparison offers={offers.data||[]} schools={schools.data||[]} today={localCalendarDay(profile.data?.timezone||'America/Chicago')} view={view} readOnly/>
 {view==='compare'&&<><OfferCompareGrid key={athleteId} offers={offers.data||[]} athleteId={!isPreview?athleteId:undefined}/>{!isPreview&&offers.data?.map(o=><OfferDocumentAccess key={o.id} athleteId={athleteId} offerId={o.id} readOnly/>)}</>}
 <Link href={ph('/parent/connections')} className="text-sm font-bold text-red-700 hover:underline">Review school relationships →</Link>
 </div></PageFrame></AppShell>
}
