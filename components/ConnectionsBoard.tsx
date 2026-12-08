'use client';
import Link from 'next/link';
import OrganizationRatingBadge from '@/components/OrganizationRatingBadge';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {shouldPromptOfferEntry} from '@/lib/offer-review';
import {Archive,Plus,Mail,School,Search,Users,ChevronDown,ChevronUp,MoreHorizontal,ArrowUpRight,X} from 'lucide-react';
import {createClient} from '@/lib/supabase-browser';
import {RECRUITING_JOURNEY,normalizeJourneyStage} from '@/lib/recruiting-journey';
import {announceSuccess,DATA_CHANGED_EVENT} from '@/lib/feedback';
import {emitDataChanged} from '@/lib/data-events';
import {contactedCoachIdsFromInteractions,latestRecordedCoachContacts} from '@/lib/coach-contact-status';
import TargetRanking from '@/components/TargetRanking';
import RecruitingStagePill from '@/components/RecruitingStagePill';
import {journeyTone} from '@/lib/recruiting-stage-colors';
import ConnectionsReviewAction,{type ConnectionReviewSummary} from '@/components/ConnectionsReviewAction';
import {CollegeLogo} from '@/components/RebelsRecruitUI';
import {headCoachFirst} from '@/lib/parent-recruiting';
const one=(v:any)=>Array.isArray(v)?v[0]:v;
const coachRowClass='flex w-full min-w-0 flex-col gap-2 px-1 py-2.5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between';
export const connectionCardClass='rounded-2xl border border-slate-200/90 bg-white px-4 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.045)] transition-[border-color,box-shadow] duration-200 hover:border-slate-300 hover:shadow-[0_7px_22px_rgba(15,23,42,0.075)] sm:px-5';
export const coachInitials=(first?:string|null,last?:string|null)=>[String(first||'').charAt(0),String(last||'').charAt(0)].join('').toUpperCase()||'C';
const fmt=(d?:string|null)=>d?new Date(`${String(d).slice(0,10)}T12:00:00`).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';
// Connections UI intentionally defaults to a compact school preview; the full list expands on demand.
type Props={athleteId:string;initialColleges:any[];initialCoaches:any[];initialAvailableCoaches?:any[];initialActivity?:Record<string,string>;initialActions?:any[];initialContactedCoachIds?:string[];initialSearch?:string;recruitingStage?:string;readOnly?:boolean;initialRanks?:Record<string,number>;allowHistory?:boolean;embedded?:boolean;initialMode?:'current'|'all';initialFilter?:string;hrefContext?:(href:string)=>string;showOutsideCoaches?:boolean;allowOfferPrompt?:boolean};
type PendingArchive={kind:'college'|'coach';row:any;name:string}|null;
export default function ConnectionsBoard({athleteId,initialColleges,initialCoaches,initialAvailableCoaches=[],initialActivity={},initialActions=[],initialContactedCoachIds=[],initialSearch='',recruitingStage='build',readOnly=false,initialRanks={},allowHistory=true,embedded=false,initialMode='current',initialFilter='all',hrefContext=(href)=>href,showOutsideCoaches=true,allowOfferPrompt=false}:Props){
 const c=createClient();const guided=recruitingStage==='explore'||recruitingStage==='build';const[colleges,setColleges]=useState(initialColleges),[coaches,setCoaches]=useState(initialCoaches),[availableStaff,setAvailableStaff]=useState<any[]>(initialAvailableCoaches),[activity,setActivity]=useState<Record<string,string>>(initialActivity),[actions,setActions]=useState<any[]>(initialActions),[mode,setMode]=useState<'current'|'all'>(initialMode),[search,setSearch]=useState(initialSearch),[busy,setBusy]=useState(''),[pending,setPending]=useState<PendingArchive>(null),[error,setError]=useState(''),[sort,setSort]=useState(readOnly&&!Object.keys(initialRanks).length?'school':'rank'),[filter,setFilter]=useState(initialFilter),[showSchools,setShowSchools]=useState(false),[lastConnected,setLastConnected]=useState<{id:string;name:string;created:boolean;archivedAt:string|null;archivedReason:string|null}|null>(null),[contactedCoachIds,setContactedCoachIds]=useState<string[]>(initialContactedCoachIds),[staffSearchLoading,setStaffSearchLoading]=useState(false),[staffSearchError,setStaffSearchError]=useState(false),[staffRefreshRevision,setStaffRefreshRevision]=useState(0);
 const [expandedSchools,setExpandedSchools]=useState<Record<string,boolean>>({});
 const router=useRouter(),offerDialog=useRef<HTMLDialogElement>(null),[offerPrompt,setOfferPrompt]=useState<{id:string;name:string}|null>(null);
 useEffect(()=>{if(offerPrompt&&!offerDialog.current?.open)offerDialog.current?.showModal();if(!offerPrompt&&offerDialog.current?.open)offerDialog.current.close()},[offerPrompt]);
 useEffect(()=>{if(readOnly)return;let active=true;async function sync(){if(!athleteId||!active)return;const[schools,staff,acts,recruitingActions]=await Promise.all([c.from('athlete_colleges').select('id,college_id,status,archived_at,archived_reason,created_at,colleges(id,name,division,state,city,conference,website,logo_url)').eq('athlete_user_id',athleteId),c.from('athlete_coaches').select('id,coach_id,college_id,archived_at,archived_reason,last_contact_date,next_step,relationship_rating,colleges(id,name,website,logo_url),college_coaches(id,college_id,first_name,last_name,title,email,contact_verification_needed)').eq('athlete_user_id',athleteId),c.from('interactions').select('college_id,coach_id,type,date,date_precision,created_at,interaction_recipients(coach_id)').eq('athlete_user_id',athleteId).order('created_at',{ascending:false}).limit(2000),c.from('gmail_recruiting_messages').select('interaction_id,coach_id,college_id,recruiting_intent,next_action,action_due_date,action_state,action_required,action_updated_at,received_at').eq('athlete_user_id',athleteId).eq('action_required',true).order('received_at',{ascending:false})]);if(!active)return;if(!schools.error)setColleges(schools.data||[]);if(!staff.error){const dates=latestRecordedCoachContacts(acts.data||[]);setCoaches((staff.data||[]).map(r=>({...r,last_contact_date:[r.last_contact_date,dates[r.coach_id]].filter(Boolean).sort().pop()||null})))}if(!acts.error){setContactedCoachIds(contactedCoachIdsFromInteractions(acts.data||[]));const m:Record<string,string>={};for(const a of acts.data||[]){if(a.college_id&&!m[a.college_id])m[a.college_id]=a.date||a.created_at}setActivity(m)};if(!recruitingActions.error)setActions(recruitingActions.data||[])}function changed(e:Event){const d=(e as CustomEvent).detail||{};if(['connection','coach','athlete_colleges','athlete_coaches','interaction'].includes(d.entity))void sync()}window.addEventListener(DATA_CHANGED_EVENT,changed);return()=>{active=false;window.removeEventListener(DATA_CHANGED_EVENT,changed)}},[athleteId,readOnly]);
 // Shared canonical coaching staff is informational until the athlete
 // explicitly adds a coach relationship. Do not populate athlete_coaches here.
 // Refresh only when tracked school IDs change, not on each journey-stage edit.
 const staffSchoolKey=useMemo(()=>[...new Set(colleges.map((row:any)=>one(row.colleges)?.id).filter(Boolean))].sort().join(','),[colleges]);
 useEffect(()=>{
  if(readOnly)return;
  const ids=staffSchoolKey?staffSchoolKey.split(','):[];
  let active=true;
  async function refreshAvailable(){
   if(!ids.length){setAvailableStaff([]);setStaffSearchLoading(false);setStaffSearchError(false);return}
   setStaffSearchLoading(true);
   setStaffSearchError(false);
   try{
    const results:any[]=[];
    for(let start=0;start<ids.length;start+=30){
     const {data,error}=await c.from('college_coaches')
      .select('id,college_id,first_name,last_name,title,email,verification_status,contact_verification_needed,role_category,staff_sort_order')
      .in('college_id',ids.slice(start,start+30)).eq('lifecycle_status','active')
      .order('last_name',{ascending:true}).limit(1000);
     if(error)throw error;
     results.push(...(data||[]));
    }
    if(active)setAvailableStaff(results);
   }catch(err){
    console.error('Available college staff could not load',err);
    if(active)setStaffSearchError(true);
   }finally{
    if(active)setStaffSearchLoading(false);
   }
  }
  void refreshAvailable();
  return()=>{active=false};
 },[staffSchoolKey,staffRefreshRevision,readOnly]);
 const availableBySchool=useMemo(()=>{
  const result:Record<string,any[]>={};
  for(const coach of availableStaff){
   if(!coach.college_id)continue;
   (result[coach.college_id]||=[]).push(coach);
  }
  for(const list of Object.values(result))list.sort((a:any,b:any)=>{
   const rank=(coach:any)=>{
    const role=String(coach.role_category||'').toLowerCase();
    const title=String(coach.title||'').toLowerCase();
    if(role==='head_coach'||(title.includes('head')&&!title.includes('associate')&&!title.includes('assistant')))return 0;
    if(role==='associate_head_coach'||title.includes('associate head'))return 1;
    if(role==='assistant_coach'||title.includes('assistant')||title.includes('asst'))return 2;
    return 3;
   };
   return rank(a)-rank(b)||(a.staff_sort_order??999)-(b.staff_sort_order??999)||
    String(a.last_name).localeCompare(String(b.last_name));
  });
  return result;
 },[availableStaff]);
 const [schoolReviewStats,setSchoolReviewStats]=useState<Record<string,ConnectionReviewSummary>>({});
 const [coachReviewStats,setCoachReviewStats]=useState<Record<string,ConnectionReviewSummary>>({});
 const [reviewRevision,setReviewRevision]=useState(0);
 const [canReview,setCanReview]=useState(false);
 const reviewSchoolIds=useMemo(()=>[...new Set(colleges.map((row:any)=>one(row.colleges)?.id).filter(Boolean))] as string[],[colleges]);
 const reviewCoachIds=useMemo(()=>[...new Set(coaches.map((row:any)=>one(row.college_coaches)?.id).filter(Boolean))] as string[],[coaches]);
 const schoolReviewKey=[...reviewSchoolIds].sort().join(',');
 const coachReviewKey=[...reviewCoachIds].sort().join(',');
 useEffect(()=>{
  if(readOnly)return;
  let active=true;
  async function refreshReviews(){
   const viewer=await c.auth.getUser();
   if(!active)return;
   const allowed=!!viewer.data.user&&viewer.data.user.id===athleteId;
   setCanReview(allowed);
   const schoolIds=schoolReviewKey?schoolReviewKey.split(','):[];
   const coachIds=coachReviewKey?coachReviewKey.split(','):[];
   const empty={data:[],error:null};
   const [schoolSummary,coachSummary,schoolMine,coachMine]=await Promise.all([
    schoolIds.length
     ?c.from('athlete_recruiting_experience_summary').select('college_id,response_count,overall_experience')
       .eq('subject_type','program').is('coach_id',null).in('college_id',schoolIds)
     :Promise.resolve(empty),
    coachIds.length
     ?c.from('athlete_recruiting_experience_summary').select('coach_id,response_count,overall_experience')
       .eq('subject_type','coach').in('coach_id',coachIds)
     :Promise.resolve(empty),
    allowed&&schoolIds.length
     ?c.from('athlete_recruiting_experiences').select('college_id,core_completed_at')
       .eq('athlete_user_id',athleteId).eq('subject_type','program').is('coach_id',null).in('college_id',schoolIds)
     :Promise.resolve(empty),
    allowed&&coachIds.length
     ?c.from('athlete_recruiting_experiences').select('coach_id,core_completed_at')
       .eq('athlete_user_id',athleteId).eq('subject_type','coach').in('coach_id',coachIds)
     :Promise.resolve(empty)
   ]);
   if(!active)return;
   if(schoolSummary.error||coachSummary.error||schoolMine.error||coachMine.error){
    console.warn('Connections review summary could not fully load',schoolSummary.error||coachSummary.error||schoolMine.error||coachMine.error);
   }
   const ownSchools=new Set((schoolMine.data||[]).filter((r:any)=>r.core_completed_at).map((r:any)=>r.college_id));
   const ownCoaches=new Set((coachMine.data||[]).filter((r:any)=>r.core_completed_at).map((r:any)=>r.coach_id));
   const schools:Record<string,ConnectionReviewSummary>={};
   for(const row of schoolSummary.data||[]){
    if(!row.college_id)continue;
    schools[row.college_id]={count:Number(row.response_count||0),score:row.overall_experience!=null?Number(row.overall_experience):null,mine:ownSchools.has(row.college_id)};
   }
   for(const id of ownSchools){if(!schools[String(id)])schools[String(id)]={count:0,score:null,mine:true};else schools[String(id)].mine=true}
   const coachRows:Record<string,ConnectionReviewSummary>={};
   for(const row of coachSummary.data||[]){
    if(!row.coach_id)continue;
    coachRows[row.coach_id]={count:Number(row.response_count||0),score:row.overall_experience!=null?Number(row.overall_experience):null,mine:ownCoaches.has(row.coach_id)};
   }
   for(const id of ownCoaches){if(!coachRows[String(id)])coachRows[String(id)]={count:0,score:null,mine:true};else coachRows[String(id)].mine=true}
   setSchoolReviewStats(schools);
   setCoachReviewStats(coachRows);
  }
  void refreshReviews();
  return()=>{active=false};
 },[athleteId,schoolReviewKey,coachReviewKey,reviewRevision,readOnly]);
 const reviewClosed=useCallback(()=>setReviewRevision(v=>v+1),[]);
 const rankingColleges=useMemo(()=>colleges.filter(r=>!r.archived_at),[colleges]);
 const [rankBySchool,setRankBySchool]=useState<Record<string,number>>(initialRanks);
 const handleRanksChange=useCallback((ranks:Array<{collegeId:string|null;rank:number}>)=>{
  const next:Record<string,number>={};
  for(const row of ranks)if(row.collegeId&&Number.isFinite(row.rank)&&row.rank>0)next[row.collegeId]=row.rank;
  setRankBySchool(next);
 },[]);
 const q=search.trim().toLowerCase();
 const divisionLabel=(v?:string|null)=>String(v||'').trim().toUpperCase()==='JC'?'JUCO':v;
 const visibleColleges=useMemo(()=>colleges.filter(r=>{if(mode==='current'&&r.archived_at)return false;const x=one(r.colleges)||{},stage=normalizeJourneyStage(r.status),d=String(x.division||'').toLowerCase().replace(/[^a-z0-9]/g,'');const coachText=[...coaches.filter(cr=>(mode==='all'||!cr.archived_at)&&(cr.college_id===x.id||one(cr.colleges)?.id===x.id)).map(cr=>one(cr.college_coaches)||{}),...(availableBySchool[x.id]||[])].map(p=>[p.first_name,p.last_name,p.title,p.email].join(' ')).join(' ');if(q&&![x.name,divisionLabel(x.division),x.state,x.city,x.conference,stage,coachText].filter(Boolean).join(' ').toLowerCase().includes(q))return false;if(filter==='d1'&&!(d.includes('d1')||d.includes('division1')))return false;if(filter==='d2'&&!(d.includes('d2')||d.includes('division2')))return false;if(filter==='d3'&&!(d.includes('d3')||d.includes('division3')))return false;if(filter==='naia'&&!d.includes('naia'))return false;if(filter==='juco'&&!(d.includes('juco')||d.includes('njcaa')||d==='jc'))return false;if(RECRUITING_JOURNEY.some(s=>s===filter)&&stage!==filter)return false;if(filter==='needs'){const last=coaches.filter(cr=>cr.college_id===x.id||one(cr.colleges)?.id===x.id).map(cr=>cr.last_contact_date).filter(Boolean).sort().slice(-1)[0];if(last&&Date.now()-new Date(last+'T12:00:00').getTime()<=30*86400000)return false}return true}),[colleges,coaches,availableBySchool,mode,q,filter]);
 useEffect(()=>{setShowSchools(false)},[mode,q,filter,sort]);
 const contactedCoachSet=useMemo(()=>new Set(contactedCoachIds),[contactedCoachIds]);
 const hasContact=(row:any)=>Boolean(row.last_contact_date)||contactedCoachSet.has(row.coach_id||one(row.college_coaches)?.id);
 const visibleCoaches=useMemo(()=>coaches.filter(r=>(mode==='all'||!r.archived_at)&&(!q||[one(r.college_coaches)?.first_name,one(r.college_coaches)?.last_name,one(r.college_coaches)?.title,one(r.college_coaches)?.email,one(r.colleges)?.name].filter(Boolean).join(' ').toLowerCase().includes(q))),[coaches,mode,q]);
 async function connectExistingCoach(staff:any,schoolId:string){
  if(readOnly||busy)return;
  const name=[staff.first_name,staff.last_name].filter(Boolean).join(' ')||'Coach';
  setError('');setLastConnected(null);setBusy('connect-'+staff.id);
  try{
   const {data:existing,error:lookupError}=await c.from('athlete_coaches')
    .select('id,archived_at,archived_reason').eq('athlete_user_id',athleteId)
    .eq('coach_id',staff.id).maybeSingle();
   if(lookupError)throw lookupError;
   let id=existing?.id as string|undefined;
   if(existing){
    if(existing.archived_at){
     const restored=await c.from('athlete_coaches').update({college_id:schoolId,archived_at:null,archived_reason:null})
      .eq('id',existing.id).eq('athlete_user_id',athleteId);
     if(restored.error)throw restored.error;
    }
   }else{
    const inserted=await c.from('athlete_coaches').insert({
     athlete_user_id:athleteId,college_id:schoolId,coach_id:staff.id,
     archived_at:null,archived_reason:null
    }).select('id').single();
    if(inserted.error){
     if(inserted.error.code!=='23505')throw inserted.error;
     const found=await c.from('athlete_coaches').select('id').eq('athlete_user_id',athleteId)
      .eq('coach_id',staff.id).single();
     if(found.error)throw found.error;
     id=found.data.id;
    }else id=inserted.data.id;
   }
   const loaded=await c.from('athlete_coaches')
    .select('id,coach_id,college_id,archived_at,archived_reason,last_contact_date,next_step,relationship_rating,colleges(id,name,website,logo_url),college_coaches(id,college_id,first_name,last_name,title,email,contact_verification_needed)')
    .eq('id',id!).eq('athlete_user_id',athleteId).single();
   if(loaded.error)throw loaded.error;
   setCoaches(rows=>[...rows.filter(row=>row.id!==id),loaded.data]);
   setLastConnected({id:id!,name,created:!existing,archivedAt:existing?.archived_at||null,archivedReason:existing?.archived_reason||null});
   emitDataChanged('athlete_coaches',existing?'restore':'create',id!);
   announceSuccess(name+' added to My Coach Connections.');
  }catch(e:any){setError(e?.message||'Could not connect this coach. Please try again.')}
  finally{setBusy('')}
 }
 async function undoConnect(){
  if(readOnly||!lastConnected||busy)return;
  const action=lastConnected;setBusy('undo-'+action.id);setError('');
  try{
   const r=action.created
    ?await c.from('athlete_coaches').delete().eq('id',action.id).eq('athlete_user_id',athleteId)
    :await c.from('athlete_coaches').update({archived_at:action.archivedAt,archived_reason:action.archivedReason})
      .eq('id',action.id).eq('athlete_user_id',athleteId);
   if(r.error)throw r.error;
   setCoaches(rows=>action.created?rows.filter(row=>row.id!==action.id):rows.map(row=>row.id===action.id?{...row,archived_at:action.archivedAt,archived_reason:action.archivedReason}:row));
   setLastConnected(null);
   emitDataChanged('athlete_coaches','update',action.id);
   announceSuccess('Coach connection undone.');
  }catch(e:any){setError(e?.message||'Could not undo the coach connection.')}
  finally{setBusy('')}
 }
 async function changeStage(row:any,stage:string){if(readOnly)return;const previous=row.status;if(normalizeJourneyStage(previous)===stage)return;setError('');setColleges(p=>p.map(x=>x.id===row.id?{...x,status:stage}:x));setBusy(`stage-${row.id}`);try{const r=await fetch('/api/recruiting-journey',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({relationshipId:row.id,stage,milestoneDate:new Date().toISOString().slice(0,10),note:'',offerType:''})});if(!r.ok)throw new Error();emitDataChanged('athlete_colleges','update',row.id);announceSuccess('Progress updated.');if(allowOfferPrompt&&stage==='Offer'&&!row.archived_at){const school=one(row.colleges),id=row.college_id||school?.id;if(id){try{const {data,error}=await c.from('athlete_school_offers').select('id').eq('athlete_user_id',athleteId).eq('college_id',id).limit(1);if(!error&&shouldPromptOfferEntry(normalizeJourneyStage(previous),stage,!!data?.length,!!row.archived_at))setOfferPrompt({id,name:school?.name||'this school'})}catch{/* stage saved; offer lookup is optional */}}}if(allowOfferPrompt)router.refresh()}catch{setColleges(p=>p.map(x=>x.id===row.id?{...x,status:previous}:x));setError('Could not update progress. Your previous stage was restored.')}finally{setBusy('')}}
 async function confirmArchive(){if(readOnly||!pending)return;const{kind,row}=pending,at=new Date().toISOString(),school=one(row.colleges);setPending(null);setBusy(`${kind}-${row.id}`);setError('');if(kind==='college')setColleges(p=>p.map(x=>x.id===row.id?{...x,archived_at:at,archived_reason:'Stopped pursuing'}:x));else setCoaches(p=>p.map(x=>x.id===row.id?{...x,archived_at:at,archived_reason:'Stopped pursuing'}:x));try{if(kind==='college'){const a=await c.from('athlete_colleges').update({archived_at:at,archived_reason:'Stopped pursuing'}).eq('id',row.id);if(a.error)throw a.error;if(school?.id){const b=await c.from('athlete_coaches').update({archived_at:at,archived_reason:'College stopped pursuing'}).eq('college_id',school.id).is('archived_at',null);if(b.error){await c.from('athlete_colleges').update({archived_at:row.archived_at||null,archived_reason:row.archived_reason||null}).eq('id',row.id);throw b.error}setCoaches(p=>p.map(x=>x.college_id===school.id&&!x.archived_at?{...x,archived_at:at,archived_reason:'College stopped pursuing'}:x))}}else{const a=await c.from('athlete_coaches').update({archived_at:at,archived_reason:'Stopped pursuing'}).eq('id',row.id);if(a.error)throw a.error}emitDataChanged(kind==='college'?'athlete_colleges':'athlete_coaches','archive',row.id);announceSuccess(kind==='college'?'School moved to All-Time.':'Coach moved to All-Time.')}catch{if(kind==='college')setColleges(p=>p.map(x=>x.id===row.id?row:x));else setCoaches(p=>p.map(x=>x.id===row.id?row:x));setError('Could not archive this relationship. Your previous state was restored.')}finally{setBusy('')}}
 async function restore(kind:'college'|'coach',row:any){if(readOnly)return;setBusy(`${kind}-${row.id}`);setError('');const setter=kind==='college'?setColleges:setCoaches;setter((p:any[])=>p.map(x=>x.id===row.id?{...x,archived_at:null,archived_reason:null}:x));try{const table=kind==='college'?'athlete_colleges':'athlete_coaches';const r=await c.from(table).update({archived_at:null,archived_reason:null}).eq('id',row.id);if(r.error)throw r.error;if(kind==='coach'&&row.college_id){const school=colleges.find(x=>x.college_id===row.college_id||one(x.colleges)?.id===row.college_id);if(school?.archived_at){const s=await c.from('athlete_colleges').update({archived_at:null,archived_reason:null}).eq('id',school.id);if(s.error){await c.from('athlete_coaches').update({archived_at:row.archived_at,archived_reason:row.archived_reason}).eq('id',row.id);throw s.error}setColleges(p=>p.map(x=>x.id===school.id?{...x,archived_at:null,archived_reason:null}:x))}}emitDataChanged(table,'restore',row.id);announceSuccess(kind==='college'?'School restored to Current Pipeline.':'Coach restored to Current Pipeline.')}catch{setter((p:any[])=>p.map(x=>x.id===row.id?row:x));setError('Could not restore this relationship. Your previous state was restored.')}finally{setBusy('')}}
 return <>{!embedded&&<div className="rr-toolbar mb-6">{readOnly?<div className="inline-flex rounded-xl bg-slate-100 p-1 self-start"><button className={`px-4 py-2 rounded-lg text-sm font-black ${mode==='current'?'bg-slate-900 text-white':''}`} onClick={()=>setMode('current')}>Current <span className="opacity-70 ml-1">{colleges.filter(x=>!x.archived_at).length}</span></button>{allowHistory&&<button className={`px-4 py-2 rounded-lg text-sm font-black ${mode==='all'?'bg-slate-900 text-white':''}`} onClick={()=>setMode('all')}>All-Time <span className="opacity-70 ml-1">{colleges.length}</span></button>}</div>:<div role="group" aria-label="Relationship history" className="flex shrink-0 items-center gap-5 border-b border-slate-200"><button type="button" aria-pressed={mode==='current'} className={`border-b-2 px-1 py-3 text-sm font-semibold ${mode==='current'?'border-red-600 text-red-700':'border-transparent text-slate-600 hover:text-slate-900'}`} onClick={()=>setMode('current')}>Current <span className="ml-1">({colleges.filter(x=>!x.archived_at).length})</span></button>{allowHistory&&<button type="button" aria-pressed={mode==='all'} className={`border-b-2 px-1 py-3 text-sm font-semibold ${mode==='all'?'border-red-600 text-red-700':'border-transparent text-slate-600 hover:text-slate-900'}`} onClick={()=>setMode('all')}>All-Time <span className="ml-1">({colleges.length})</span></button>}</div>}<div className="flex-1 min-w-[200px] flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3"><Search size={18} className="shrink-0 text-slate-500"/><input type="text" aria-label="Search schools, coaches or journey stage" className="w-full min-w-0 py-3 bg-transparent outline-none" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search schools, coaches or journey stage"/>{q&&<button type="button" aria-label="Clear search" title="Clear search" onClick={()=>setSearch('')} className="shrink-0 rounded-lg p-1.5 text-slate-600 hover:bg-slate-200 hover:text-slate-950"><X size={16}/></button>}</div>{!readOnly&&<><Link href="/colleges/new" className="btn btn-red"><Search size={16}/>Find Schools</Link><Link href="/coaches/find" className="btn"><Search size={16}/>Find Coaches</Link></>}{readOnly&&!embedded&&<Link href={hrefContext("/parent/discover")} className="btn"><Search size={16}/>Find Schools</Link>}</div>}{!guided&&<div className="mb-4 rounded-xl border bg-white px-3 py-3 space-y-2.5">
 <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Division filters"><span className="w-16 shrink-0 text-xs font-semibold text-slate-500">Division</span>{[['all','All'],['d1',readOnly?'D1':'NCAA DI'],['d2',readOnly?'D2':'NCAA DII'],['d3',readOnly?'D3':'NCAA DIII'],['naia','NAIA'],['juco','JUCO']].map(([k,l])=><button type="button" key={k} aria-pressed={filter===k} onClick={()=>setFilter(k)} className={`px-2.5 py-1.5 rounded-full border text-xs font-bold ${filter===k?'bg-slate-900 text-white border-slate-900':'bg-white hover:bg-slate-50'}`}>{l}</button>)}{!readOnly&&<div className="ml-auto border-l border-slate-200 pl-3" role="group" aria-label="Follow-through filters"><button type="button" aria-pressed={filter==='needs'} onClick={()=>setFilter(filter==='needs'?'all':'needs')} className={`px-2.5 py-1.5 rounded-full border text-xs font-bold ${filter==='needs'?'bg-slate-900 text-white border-slate-900':'bg-white hover:bg-slate-50'}`}>Needs Contact</button></div>}</div>
 <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5" role="group" aria-label="Recruiting stage filters"><span className="w-16 shrink-0 text-xs font-semibold text-slate-500">Stage</span>{RECRUITING_JOURNEY.map(s=><button type="button" key={s} aria-pressed={filter===s} onClick={()=>setFilter(filter===s?'all':s)} className={`rr-stage-pill rr-stage-filter ${journeyTone(s)}`}>{filter===s&&<span aria-hidden="true">✓&nbsp;</span>}{s}</button>)}{readOnly&&<button type="button" aria-pressed={filter==='needs'} onClick={()=>setFilter(filter==='needs'?'all':'needs')} className={`px-2.5 py-1.5 rounded-full border text-xs font-bold ${filter==='needs'?'bg-slate-900 text-white border-slate-900':'bg-white hover:bg-slate-50'}`}>Needs Contact</button>}</div>
 </div>} {error&&<div role="alert" className="mb-5 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</div>}{lastConnected&&<div role="status" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm"><span><b>{lastConnected.name}</b> added to My Coach Connections. Existing outreach history is preserved.</span><button type="button" disabled={!!busy} onClick={()=>void undoConnect()} className="font-black text-green-900 underline underline-offset-2">Undo</button></div>}

 <section className="w-full"><div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5"><div className="flex items-center gap-2"><School size={20}/><h2 className="text-xl font-black">{q ? 'Matching School Relationships' : guided ? 'Your Schools' : 'School Relationships'} ({visibleColleges.length})</h2></div><div className="flex flex-wrap items-center gap-2 sm:gap-3">{!readOnly&&<div className={mode==='current'&&!q?'shrink-0':'hidden'}><TargetRanking modal fallbackColleges={rankingColleges} onRanksChange={handleRanksChange}/></div>}{!guided&&<label className="flex items-center gap-2 whitespace-nowrap text-xs font-bold text-slate-600"><span className="whitespace-nowrap">Sort by</span><span className="relative inline-flex max-w-full items-center"><select className="input !h-11 !min-h-11 !w-[166px] max-w-full appearance-none !pr-9 py-1.5 text-[13px] font-semibold text-slate-700 sm:!h-10 sm:!min-h-10" value={sort} onChange={e=>setSort(e.target.value)}><option value="rank" disabled={readOnly&&!Object.keys(rankBySchool).length}>{readOnly?"Athlete Ranking":"My Ranking"}</option><option value="recent">Recent Activity</option><option value="strength">Relationship Strength</option><option value="division">Division</option><option value="school">School A–Z</option><option value="journey">Journey Stage</option></select><ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"/></span></label>}</div></div><div className="mb-3 flex flex-wrap items-center justify-end gap-3"><button type="button" className="text-xs font-bold text-slate-700 hover:underline" onClick={()=>{setShowSchools(true);setExpandedSchools(Object.fromEntries(visibleColleges.map(r=>[r.id,true])))}}>Expand All</button><button type="button" className="text-xs font-bold text-slate-700 hover:underline" onClick={()=>setExpandedSchools(Object.fromEntries(visibleColleges.map(r=>[r.id,false])))}>Collapse All</button></div><div className="grid gap-3">{[...visibleColleges].sort((a,b)=>{const ax=one(a.colleges),bx=one(b.colleges);if(sort==='rank'){const ar=rankBySchool[ax?.id]??Number.MAX_SAFE_INTEGER;const br=rankBySchool[bx?.id]??Number.MAX_SAFE_INTEGER;return ar-br||(ax?.name||'').localeCompare(bx?.name||'')}if(sort==='school')return (ax?.name||'').localeCompare(bx?.name||'');if(sort==='division'){const rank=(v:string='')=>{const s=v.toUpperCase();return s.includes('D1')||s.includes('DIVISION I')?1:s.includes('D2')||s.includes('DIVISION II')?2:s.includes('D3')||s.includes('DIVISION III')?3:s.includes('NAIA')?4:s.includes('NJCAA')?5:9};return rank(ax?.division)-rank(bx?.division)||(ax?.name||'').localeCompare(bx?.name||'')}if(sort==='journey')return normalizeJourneyStage(a.status).localeCompare(normalizeJourneyStage(b.status))||(ax?.name||'').localeCompare(bx?.name||'');const activityTime=(r:any)=>{const sid=one(r.colleges)?.id;const interaction=activity[sid]?new Date(activity[sid]).getTime():0;const coachContact=coaches.filter(cr=>!cr.archived_at&&(cr.college_id===sid||one(cr.colleges)?.id===sid)).reduce((m,cr)=>Math.max(m,cr.last_contact_date?new Date(cr.last_contact_date).getTime():0),0);return Math.max(interaction,coachContact)};if(sort==='strength'){const strength=(r:any)=>{const sid=one(r.colleges)?.id;return coaches.filter(cr=>!cr.archived_at&&(cr.college_id===sid||one(cr.colleges)?.id===sid)).reduce((n,cr)=>n+(cr.last_contact_date?1:0)+(cr.next_step?1:0),0)};return strength(b)-strength(a)||(ax?.name||'').localeCompare(bx?.name||'')}return activityTime(b)-activityTime(a)||new Date(b.created_at||0).getTime()-new Date(a.created_at||0).getTime()}).slice(0,mode==='current'||showSchools||!!q?undefined:5).map(row=>{const x=one(row.colleges),stage=normalizeJourneyStage(row.status),schoolId=x?.id;const activeCoaches=coaches.filter(cr=>!cr.archived_at&&(cr.college_id===schoolId||one(cr.colleges)?.id===schoolId));const linkedCoachIds=new Set(coaches.filter(cr=>!cr.archived_at&&(cr.college_id===schoolId||one(cr.colleges)?.id===schoolId)).map(cr=>one(cr.college_coaches)?.id));const otherStaff=(availableBySchool[schoolId]||[]).filter((coach:any)=>!linkedCoachIds.has(coach.id));const last=activeCoaches.map(cr=>cr.last_contact_date).filter(Boolean).sort().slice(-1)[0];const open=expandedSchools[row.id]??(!!q);return <div key={row.id} className={`${connectionCardClass} ${!readOnly?'!py-3':''} ${row.archived_at?'opacity-70':''}`}>
<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
 <div className="flex min-w-0 flex-1 items-start gap-2.5">
  <CollegeLogo name={x?.name||'School'} logoUrl={x?.logo_url} website={x?.website} size="lg"/>
  <div className="min-w-0 flex-1">
   <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
    {rankBySchool[schoolId]!=null&&<span title={`${readOnly?'Athlete':'My'} target ranking: #${rankBySchool[schoolId]}`} className={`inline-flex h-6 shrink-0 items-center rounded-full px-2 text-xs font-black ${rankBySchool[schoolId]<=5?'bg-red-50 text-red-700 ring-1 ring-inset ring-red-100':'bg-slate-100 text-slate-600'}`}>#{rankBySchool[schoolId]}</span>}
    <Link href={hrefContext(`/colleges/${schoolId}`)} className="text-base font-black tracking-tight text-slate-900 hover:text-red-700 sm:text-lg">{x?.name||'School'}</Link>
    
   </div>
   <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
    <span>{divisionLabel(x?.division)||'Division not listed'}</span>
    <span aria-hidden="true" className="text-slate-300">·</span>
    <span>{[x?.city,x?.state].filter(Boolean).join(', ')||'Location not listed'}</span>
    {!guided&&x?.conference&&<><span aria-hidden="true" className="text-slate-300">·</span><span>{x.conference}</span></>}
   </div>
   {!guided&&<div className="mt-1 text-[11px] text-slate-500">Last contact: {last?fmt(last):'None yet'}</div>}
  </div>
 </div>
 <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2 self-start sm:justify-end">
  {readOnly||row.archived_at||guided?<RecruitingStagePill stage={stage} archived={!!row.archived_at}/>:<span className={`relative inline-flex max-w-full items-center ${journeyTone(stage)}`}>
   <select aria-label={`Recruiting stage for ${x?.name||'school'}`} title="Update recruiting progress" className={`input rr-connection-stage-select rr-stage-select ${journeyTone(stage)}`} value={stage} disabled={busy===`stage-${row.id}`} onChange={e=>changeStage(row,e.target.value)}>
    {RECRUITING_JOURNEY.map(s=><option key={s}>{s}</option>)}
   </select><ChevronDown size={14} aria-hidden="true" className="rr-connection-stage-chevron pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"/>
  </span>}
  {!readOnly&&<details data-action-menu className="relative">
   <summary title="More school actions" className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-500 sm:h-10 sm:w-10 [&::-webkit-details-marker]:hidden">
    <MoreHorizontal size={18} aria-hidden="true"/><span className="sr-only">More actions for {x?.name||'school'}</span>
   </summary>
   <div className="absolute right-0 top-11 z-20 min-w-[180px] rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
    <button type="button" disabled={!!busy} onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');row.archived_at?void restore('college',row):setPending({kind:'college',row,name:x?.name||'this school'})}}
     className={`w-full rounded-md px-3 py-2 text-left text-xs font-bold hover:bg-slate-50 disabled:opacity-50 ${row.archived_at?'text-green-700':'text-red-700'}`}>
     {row.archived_at?'Restore to Current':'Stop Pursuing'}
    </button>
   </div>
  </details>}
 </div>
</div>
<div className={`${readOnly?'mt-3':'mt-2'} flex flex-wrap items-center gap-x-3 gap-y-2`}>
 <button type="button" aria-expanded={open} aria-controls={`school-details-${row.id}`} aria-label={(open?"Hide coaches for ":"View coaches for ")+(x?.name||"school")} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:border-red-300 hover:bg-red-50 hover:text-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-600" onClick={()=>setExpandedSchools(v=>({...v,[row.id]:!open}))}><Users size={14}/>{open?'Hide Coaches':`View Coaches (${activeCoaches.length})`}{open?<ChevronUp size={14}/>:<ChevronDown size={14}/>}</button>
 {!readOnly&&schoolId&&<ConnectionsReviewAction kind="school" targetId={schoolId} name={x?.name||'School'} summary={schoolReviewStats[schoolId]} canReview={canReview} onClose={reviewClosed}/>}
 {schoolId&&<Link href={hrefContext(`/colleges/${schoolId}`)} className="ml-auto inline-flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-red-700 hover:underline">View School<ArrowUpRight size={13}/></Link>}
 </div>
<div id={`school-details-${row.id}`} hidden={!open} className="mt-3 border-t border-slate-200 pt-1">
{activeCoaches.length>0&&<section className="mt-3">
 <div className="flex items-center justify-between gap-3 px-1">
  <h3 className="text-xs font-black uppercase tracking-[0.12em] text-slate-700">{readOnly?"Coach Relationships":"My Coach Connections"}</h3>
  <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 ring-1 ring-inset ring-slate-200">{activeCoaches.length} saved</span>
 </div>
 <div className="mt-2 divide-y divide-slate-100">
  {[...activeCoaches].sort(headCoachFirst).map(cr=>{
   const coach=one(cr.college_coaches),name=[coach?.first_name,coach?.last_name].filter(Boolean).join(' ')||'Coach';
   const contacted=hasContact(cr);
   return <div key={cr.id} className={coachRowClass}>
    <div className="flex min-w-0 flex-1 items-center gap-3">
     <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-black text-slate-700">{coachInitials(coach?.first_name,coach?.last_name)}</span>
     <div className="min-w-0">
      <Link href={hrefContext(`/coaches/${coach?.id}`)} className="text-sm font-black text-slate-900 hover:text-red-700 hover:underline">{name}</Link>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5"><span className="text-xs text-slate-600">{coach?.title||'Softball Coach'}</span>{!readOnly&&coach?.id&&<ConnectionsReviewAction kind="coach" targetId={coach.id} name={name} collegeId={schoolId} summary={coachReviewStats[coach.id]} canReview={canReview} onClose={reviewClosed}/>}</div>
     </div>
    </div>
    <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
     <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${contacted?'bg-green-50 text-green-800':'bg-slate-100 text-slate-600'}`}>{contacted?'Contacted':readOnly?'No recorded contact':'Not Contacted'}</span>
     {readOnly?<Link href={hrefContext(`/coaches/${coach?.id}`)} className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-red-700">View Coach<ArrowUpRight size={13}/></Link>:coach?.contact_verification_needed?<span className="text-xs font-semibold text-amber-700">Email under review</span>
      :<Link href={`/coaches/${coach?.id}?emailStarter=custom`} className="inline-flex min-h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 sm:flex-none"><Mail size={14}/>Email Coach</Link>}
    </div>
   </div>;
  })}
 </div>
</section>}
{!readOnly&&!row.archived_at&&otherStaff.length>0&&<section className={`mt-3 ${activeCoaches.length?"border-t border-slate-200 pt-3":""}`}>
 <div className="flex items-center justify-between gap-3">
  <h3 className="text-xs font-black uppercase tracking-[0.12em] text-slate-700">Available Coaches</h3>
  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">{otherStaff.length} available</span>
 </div>
 <div className="mt-2 divide-y divide-slate-100">
  {otherStaff.map((staff:any)=>{
   const name=[staff.first_name,staff.last_name].filter(Boolean).join(' ')||'Coach';
   return <div key={staff.id} className={coachRowClass}>
    <div className="flex min-w-0 flex-1 items-center gap-3">
     <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-black text-slate-700">{coachInitials(staff.first_name,staff.last_name)}</span>
     <div className="min-w-0">
      <Link href={`/coaches/${staff.id}`} className="text-sm font-black text-slate-900 hover:text-red-700 hover:underline">{name}</Link>
      <p className="mt-0.5 text-xs text-slate-600">{staff.title||'Softball Coach'}</p>
      {staff.verification_status==='unverified'&&<p className="mt-1 text-[11px] font-semibold text-amber-700">Pending verification</p>}
     </div>
    </div>
    <button type="button" disabled={!!busy} onClick={()=>void connectExistingCoach(staff,schoolId)}
     className="inline-flex min-h-8 w-full shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-500 disabled:opacity-50 sm:w-auto">
     <Plus size={14}/>{busy==='connect-'+staff.id?'Adding…':'Add Connection'}
    </button>
   </div>;
  })}
 </div>
</section>}
{readOnly&&activeCoaches.length===0&&<p className="muted text-sm py-3">No current coach relationships at this school.</p>}{!readOnly&&!row.archived_at&&activeCoaches.length===0&&otherStaff.length===0&&<section className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-4">
 <div className="flex items-start gap-3">
  <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500"><Users size={18}/></span>
  <div className="min-w-0">
   <h3 className="text-sm font-black text-slate-900">No softball coaches listed yet</h3>
   <p className="mt-1 text-xs text-slate-600">Search the shared directory or add a coach if they aren't listed.</p>
   <Link href={`/coaches/find?search=${encodeURIComponent(x?.name||'')}&college=${encodeURIComponent(schoolId||'')}`}
    className="mt-3 inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"><Search size={14}/>Find or Add Coach</Link>
  </div>
 </div>
</section>}
{!readOnly&&!row.archived_at&&(activeCoaches.length>0||otherStaff.length>0)&&<Link href={`/coaches/new?college=${schoolId}&returnTo=%2Fconnections`} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-red-700"><Plus size={13}/>Coach not listed? Add one</Link>}</div></div>})}</div>{visibleColleges.length===0&&<div role="status" className="rounded-xl border bg-white p-5 text-sm text-slate-600">
 {staffSearchLoading?'Searching schools and available coaching staff…':(q?'No school relationships or coaches match this search.':'No school relationships match this view.')}
 {staffSearchError&&<div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-amber-800">
  <span>Some shared coaching staff could not be refreshed, so results may be incomplete.</span>
  <button type="button" onClick={()=>setStaffRefreshRevision(n=>n+1)} className="font-bold underline underline-offset-2">Try again</button>
 </div>}
 </div>}{mode==='all'&&visibleColleges.length>5&&!q&&<button type="button" onClick={()=>setShowSchools(v=>!v)} className="mt-3 w-full rounded-xl border bg-white px-4 py-3 text-sm font-black hover:bg-slate-50 flex items-center justify-center gap-2">{showSchools?<><ChevronUp size={16}/>View Less</>:<><ChevronDown size={16}/>View All {visibleColleges.length} Schools</>}</button>}</section>
 {showOutsideCoaches&&(()=>{
  const schoolIds=new Set(colleges.filter(r=>mode==='all'||!r.archived_at).map(r=>one(r.colleges)?.id).filter(Boolean));
  const other=[...visibleCoaches].filter(r=>!schoolIds.has(r.college_id||one(r.colleges)?.id))
   .sort((a,b)=>(b.last_contact_date?new Date(b.last_contact_date).getTime():0)-(a.last_contact_date?new Date(a.last_contact_date).getTime():0));
  if(!other.length)return null;
  return <section className="mt-10">
   <div className="mb-4 flex items-center gap-2"><Users size={20}/><h2 className="text-xl font-black">{readOnly?"Coach Connections Outside Current Schools":"Coach Connections Outside My Schools"}</h2></div>
   <div className="grid gap-3">{other.map(row=>{
    const x=one(row.colleges),coach=one(row.college_coaches),name=[coach?.first_name,coach?.last_name].filter(Boolean).join(' ')||'Coach';
    return <div key={row.id} className="flex flex-col gap-4 rounded-2xl border bg-white p-5 shadow-sm sm:flex-row sm:items-center">
     <div className="min-w-0 flex-1">
      <Link href={hrefContext(`/coaches/${coach?.id}`)} className="text-lg font-black hover:text-red-700">{name}</Link>
      <div className="muted mt-1 text-sm">{[coach?.title,x?.name,row.last_contact_date?`Last contact ${fmt(row.last_contact_date)}`:'Last contact never'].filter(Boolean).join(' · ')}</div>{!readOnly&&coach?.id&&<ConnectionsReviewAction kind="coach" targetId={coach.id} name={name} collegeId={row.college_id||x?.id||coach?.college_id||''} summary={coachReviewStats[coach.id]} canReview={canReview} onClose={reviewClosed}/>} 
      <span className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${hasContact(row)?'bg-green-50 text-green-800':'bg-slate-100 text-slate-600'}`}>{hasContact(row)?'Contacted':readOnly?'No recorded contact':'Not Contacted'}</span>
      {row.next_step&&<div className="mt-2 text-sm"><span className="font-black">Next:</span> {row.next_step}</div>}
     </div>
     {x?.id&&!schoolIds.has(x.id)&&<Link href={hrefContext(`/colleges/${x.id}`)} className="btn self-start px-3 py-2 text-sm">View School</Link>}
    </div>;
   })}</div>
  </section>;
 })()}
 {!readOnly&&allowOfferPrompt&&<dialog ref={offerDialog} onCancel={e=>{e.preventDefault();setOfferPrompt(null)}} aria-labelledby="offer-prompt-title" className="m-auto w-[min(92vw,440px)] rounded-2xl bg-white p-6 shadow-xl border backdrop:bg-slate-950/45"><h2 id="offer-prompt-title" className="text-xl font-black">Congratulations on your offer!</h2><p className="mt-3 text-sm text-slate-700">You've moved {offerPrompt?.name} to the Offer stage.</p><p className="mt-2 text-sm">Would you like to record your offer details?</p><div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" className="btn" onClick={()=>setOfferPrompt(null)}>Maybe Later</button>{offerPrompt&&<Link className="btn btn-red" href={'/offers?school='+encodeURIComponent(offerPrompt.id)} onClick={()=>setOfferPrompt(null)}>Record Offer</Link>}</div></dialog>}
 {!readOnly&&pending&&<div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 px-4" onMouseDown={()=>!busy&&setPending(null)}><div role="dialog" aria-modal="true" className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl bg-white shadow-2xl p-5 sm:p-6" onMouseDown={e=>e.stopPropagation()}><Archive size={22} className="text-red-700"/><h2 className="text-xl font-black mt-4">Stop pursuing {pending.name}?</h2><p className="muted text-sm leading-6 mt-2">It leaves Current Pipeline, but its history remains in All-Time. Nothing is deleted.</p><div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 mt-6 [&>button]:w-full sm:[&>button]:w-auto"><button className="btn" onClick={()=>setPending(null)}>Cancel</button><button className="btn btn-red" onClick={confirmArchive}>Stop Pursuing</button></div></div></div>}</>;
}
