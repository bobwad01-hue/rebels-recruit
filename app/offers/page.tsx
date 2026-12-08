import Link from 'next/link';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import AppShell from '@/components/AppShell';
import OffersWorkspace from '@/components/OffersWorkspace';
import {localCalendarDay} from '@/lib/recruiting-planning';
import {PageFrame} from '@/components/ProductUI';
import {createClient} from '@/lib/supabase-server';
import {resolveOwnerPreview} from '@/lib/owner-preview';
async function requireAthlete(c:any,id:string){const {data,error}=await c.from('user_roles').select('role').eq('user_id',id).eq('role','athlete').maybeSingle();if(error||!data)throw Error('Athlete access required');}
const fields=['tuition_fees','housing_meals','other_costs','academic_aid','athletic_aid','other_grants'] as const;

const safeMoney=(value:FormDataEntryValue|null)=>{if(value==null||String(value).trim()==='')return null;const n=Number(value);if(!Number.isFinite(n)||n<0||n>10000000)throw Error('Enter a valid nonnegative amount');return Math.round(n*100)/100;};
const safeDate=(v:FormDataEntryValue|null)=>{const s=String(v||'');if(!s)return null;if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||Number.isNaN(Date.parse(s)))throw Error('Invalid date');return s;};
const textValue=(v:FormDataEntryValue|null,max=1500)=>String(v||'').trim().slice(0,max);

async function saveOffer(form:FormData){
 'use server';
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)throw Error('Sign in first');
 await requireAthlete(supabase,user.id);
 const collegeId=String(form.get('college_id')||'');
 const {data:college}=await supabase.from('colleges').select('id').eq('id',collegeId).maybeSingle();
 if(!college)throw Error('Choose a valid school');
 const values:Record<string,unknown>={athlete_user_id:user.id,college_id:collegeId,offer_date:safeDate(form.get('offer_date')),decision_deadline:safeDate(form.get('decision_deadline')),status:'considering',notes:textValue(form.get('notes')),renewal_terms:textValue(form.get('renewal_terms')),athletic_opportunity:textValue(form.get('athletic_opportunity')),academic_notes:textValue(form.get('academic_notes')),updated_at:new Date().toISOString()};
 for(const field of [...fields,...["annual_cost","combined_aid","quoted_balance","student_loans","work_study","additional_annual_expenses"]])values[field]=safeMoney(form.get(field));
 for(const [key,allowed] of Object.entries({entry_method:['summary','itemized','quoted'],quote_basis:['net','financed','unknown'],deadline_kind:['fixed','none','unknown'],offer_type:['verbal','written','estimate','final']})){const value=String(form.get(key)||'');if(value&&!allowed.includes(value))throw Error('Invalid offer field');values[key]=value|| (key==='offer_type'?null:key==='entry_method'?'itemized':'unknown');}
 if(values.deadline_kind!=='fixed')values.decision_deadline=null;if(values.deadline_kind==='fixed'&&!values.decision_deadline)throw Error('Enter the deadline date');
 for(const k of ['cost_year','cost_scope','aid_conditions'])values[k]=textValue(form.get(k),k==='cost_year'?40:1500);
 const {data:tracked,error:trackedError}=await supabase.from('athlete_colleges').select('id').eq('athlete_user_id',user.id).eq('college_id',collegeId).is('archived_at',null).limit(1);if(trackedError)throw Error('Unable to verify school access');
 const {data:existing,error:lookupError}=await supabase.from('athlete_school_offers').select('id,status').eq('athlete_user_id',user.id).eq('college_id',collegeId).maybeSingle();
 if(lookupError)throw Error('Unable to verify existing offer');
 if(existing)values.status=existing.status;else if(!tracked?.length)throw Error('Add this school in Connections first');
 const documentOnly=form.get('document_only')==='yes';
 if(documentOnly&&existing)return {id:existing.id,athleteId:user.id};
 // Attachment-only records must never overwrite previously recorded amounts, notes or status, even if another request creates the offer concurrently.
 const record=documentOnly?{athlete_user_id:user.id,college_id:collegeId,status:'considering',entry_method:'summary',quote_basis:'unknown',deadline_kind:'unknown'}:values;
 const {data:saved,error}=await supabase.from('athlete_school_offers').upsert(record,{onConflict:'athlete_user_id,college_id',ignoreDuplicates:documentOnly}).select('id').maybeSingle();
 if(error)throw Error('Could not save offer');
 let savedId=saved?.id;
 if(documentOnly&&!savedId){const {data:concurrent,error:concurrentError}=await supabase.from('athlete_school_offers').select('id').eq('athlete_user_id',user.id).eq('college_id',collegeId).maybeSingle();if(concurrentError||!concurrent)throw Error('Could not save offer');savedId=concurrent.id;}
 if(!savedId)throw Error('Could not save offer');
 revalidatePath('/offers');revalidatePath('/connections');revalidatePath('/colleges/[id]','page');revalidatePath('/dashboard');revalidatePath('/game-plan');return {id:savedId,athleteId:user.id};
}
async function updateStatus(form:FormData){
 'use server';
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect('/login');await requireAthlete(supabase,user.id);
 const id=String(form.get('id')||'');const status=String(form.get('status')||'');
 if(!['received','considering','accepted','declined','withdrawn'].includes(status))throw Error('Invalid status');
 const {data:updated,error}=await supabase.from('athlete_school_offers').update({status,updated_at:new Date().toISOString()}).eq('id',id).eq('athlete_user_id',user.id).select('id').maybeSingle();
 if(error||!updated)throw Error('Could not update status');
 revalidatePath('/offers');revalidatePath('/connections');revalidatePath('/colleges/[id]','page');revalidatePath('/dashboard');revalidatePath('/game-plan');
}
async function deleteOffer(form:FormData){
 'use server';
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect('/login');await requireAthlete(supabase,user.id);
 const id=String(form.get('id')||'');
 if(form.get('confirm_delete')!=='yes')throw Error('Confirm deletion before continuing');
 const {data:owned,error:ownershipError}=await supabase.from('athlete_school_offers').select('id').eq('id',id).eq('athlete_user_id',user.id).maybeSingle();
 if(ownershipError||!owned)throw Error('Offer not found');
 const bucket=supabase.storage.from('offer-documents');const folder=user.id+'/'+id;const {data:documents,error:listError}=await bucket.list(folder,{limit:1000});if(listError)throw Error('Could not check offer documents');if(documents?.length){const {error:removeError}=await bucket.remove(documents.map(d=>folder+'/'+d.name));if(removeError)throw Error('Could not remove offer documents');}
 const {data:removed,error}=await supabase.from('athlete_school_offers').delete().eq('id',id).eq('athlete_user_id',user.id).select('id').maybeSingle();
 if(error||!removed)throw Error('Could not delete this offer');
 revalidatePath('/offers');revalidatePath('/connections');revalidatePath('/colleges/[id]','page');revalidatePath('/dashboard');
 redirect('/offers?deleted=1');
}
export default async function Offers({searchParams}:{searchParams:Promise<{school?:string;saved?:string;deleted?:string;previewRole?:string;previewAthlete?:string;view?:string}>}){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect('/login');
 const sp=await searchParams;const preview=await resolveOwnerPreview(supabase,user.id,sp);if(preview.active)redirect('/connections');
 try{await requireAthlete(supabase,user.id)}catch{redirect('/connections')}
 const [offersResult,schoolsResult,profileResult,revisionsResult]=await Promise.all([
 supabase.from('athlete_school_offers').select('*,colleges(id,name,division,state,city,logo_url,school_type,website)').eq('athlete_user_id',user.id).order('created_at',{ascending:false}),
 supabase.from('athlete_colleges').select('college_id,status,colleges(id,name,division,state,city,logo_url,school_type,website)').eq('athlete_user_id',user.id).is('archived_at',null),
 supabase.from('profiles').select('timezone').eq('id',user.id).maybeSingle(),
 supabase.from('athlete_offer_revisions').select('id,offer_id,snapshot,recorded_at').eq('athlete_user_id',user.id).order('recorded_at',{ascending:false}).limit(500)
 ]);
 const offers=(offersResult.data||[]) as any[];
 const tracked=(schoolsResult.data||[]).map((x:any)=>Array.isArray(x.colleges)?x.colleges[0]:x.colleges).filter(Boolean);
 for(const offer of offers){const school=Array.isArray(offer.colleges)?offer.colleges[0]:offer.colleges;if(school&&!tracked.some((x:any)=>x.id===school.id))tracked.push(school);}
 return <AppShell><PageFrame size="6xl"><div className="space-y-4"><Link href="/connections" className="text-sm font-semibold text-slate-600 hover:underline">← Connections</Link>
 {sp.deleted==='1'&&<p role="status" className="text-sm text-green-800">Offer deleted. Your recruiting history is unchanged.</p>}
 {offersResult.error||schoolsResult.error?<p role="alert" className="card p-5 text-red-700">Offers or school relationships could not be loaded. Refresh to try again.</p>:<OffersWorkspace offers={offers} schools={schoolsResult.data||[]} tracked={tracked} revisions={revisionsResult.data||[]} revisionsUnavailable={!!revisionsResult.error} athleteId={user.id} today={localCalendarDay(profileResult.data?.timezone||'America/Chicago')} initialSchool={sp.school} initialView={sp.view} saveOffer={saveOffer} updateStatus={updateStatus} deleteOffer={deleteOffer}/>}
 </div></PageFrame></AppShell>;
}
