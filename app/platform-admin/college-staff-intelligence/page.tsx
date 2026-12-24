'use client';

import {useCallback,useEffect,useRef,useState} from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import AddCollegeCoachModal from '@/components/AddCollegeCoachModal';
import {AlertCircle,ArrowRight,CheckCircle2,ChevronDown,ExternalLink,Play,RefreshCw,Square,ShieldCheck,X} from 'lucide-react';

const opts=[['all','All Divisions'],['NCAA D1','D1'],['NCAA D2','D2'],['NCAA D3','D3'],['NAIA','NAIA'],['JC','JUCO']];
const groups=[
  ['all','All review schools'],['softball_discovery','Softball page discovery'],
  ['staff_discovery','Staff page discovery'],['quality','Quality gate'],
  ['timeout','Timeouts'],['not_found','Broken links / 404'],['other','Other reviews']
];
type Verification={outcome:'verified'|'incorrect_source'|'unable_to_verify'|'inactive_program';
  source_url:string|null;head_coach_name:string|null;notes:string|null;verified_by_user_id:string;
  verified_at:string;recheck_status:string;recheck_message:string|null;rechecked_at:string|null};
type Exception={college_id:string;name:string;status:string;reason:string;last_error:string|null;
  active_coach_count?:number;attempts:number;updated_at:string;staff_url:string|null;staff_navigation_url:string|null;
  softball_url:string|null;email_hosts:string[];verification:Verification|null};
type Cleanup={division:string;exceptions:Exception[];summary:Record<string,number>};
type HostEvidence={verified:boolean;school_website:string;athletics_host:string;
  evidence_url:string|null;matched_link:string|null;checked_urls:string[];message:string};
type ContactBackfill={
  run:{id:string;status:'running'|'paused'|'completed';queued_count:number;created_at:string;completed_at:string|null}|null;
  preview:{eligible:number;schools:number;missing_email:number;missing_phone:number};
  progress:{total:number;pending:number;processing:number;enriched:number;no_email:number;
    error:number;blocked:number;added_emails:number;added_phones:number}|null;
};
type ContactRecoveryCase={
  coach_id:string;coach:string;school:string;issue:string;status:string;attempts:number;
  error:string|null;source_candidate_url:string|null;review_note:string|null;
  official_bio_url:string|null;added_email:boolean;added_phone:boolean;
};
type ContactRecovery={
  total:number;retry_total:number;pending:number;processing:number;enriched:number;
  checked:number;error:number;blocked:number;needs_review:number;
  added_emails:number;added_phones:number;cases:ContactRecoveryCase[];
};
type QualityDiagnostic={college_id:string;name:string;source_url:string|null;status:string;issue:string;
  head_count:number;coaches:{name:string;title:string;role:string;has_email:boolean;has_bio:boolean}[]};

type ManualCoach={name:string;title:string;role:string;email:string;phone?:string;email_source_confirmed:boolean;head_coach_override_confirmed:boolean};
type SourceCandidate={source_url:string;partial_directory?:boolean;coaches:Array<{name:string;title:string;role:string;email:string;phone:string;comparison:string}>;missing_existing:string[]};
type SourcePreview={status:string;message:string;checked_at?:string;candidates:SourceCandidate[];checked:Array<{url:string;result:string}>;leads?:string[]};
function normalizedCoachName(value:string){
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/gi,'').toLowerCase();
}
function needsEmailSourceConfirmation(email:string,hosts:string[]){
  const domain=email.trim().toLowerCase().split("@")[1];
  return Boolean(domain&&!hosts.some(host=>domain===host||domain.endsWith("."+host)));
}
function sourceHost(value:string){
  try{const url=new URL(value);return url.protocol==="https:"?url.hostname.toLowerCase().replace(/^www\./,""):"";}
  catch{return "";}
}
const manualRoleOptions=[
  ['head_coach','Head coach'],['associate_head_coach','Associate head coach'],
  ['assistant_coach','Assistant coach'],['pitching_coach','Pitching coach'],
  ['hitting_coach','Hitting coach'],['recruiting_coordinator','Recruiting coordinator'],
  ['graduate_assistant','Graduate assistant'],['volunteer_assistant','Volunteer assistant'],
  ['other_coaching_staff','Other softball coaching staff']
];
function roleFromTitle(title:string){
  const t=title.toLowerCase();
  if(/associate.*head/.test(t))return 'associate_head_coach';
  if(/\b(?:head softball coach|softball head coach|head coach)\b/.test(t)&&!/\b(?:assistant|associate)\s+head\b/.test(t))return 'head_coach';
  if(/graduate/.test(t))return 'graduate_assistant';
  if(/volunteer/.test(t))return 'volunteer_assistant';
  if(/pitching/.test(t))return 'pitching_coach';
  if(/hitting/.test(t))return 'hitting_coach';
  if(/recruiting/.test(t))return 'recruiting_coordinator';
  return 'assistant_coach';
}
function staffFromSavedNotes(notes:string):ManualCoach[]{
  // Clipboard table rows (tabs) and copied card/vertical listings are both accepted.
  // Contact details must occur within the same coach's row or immediately following
  // name/title block. Never infer an address or attach an unrelated footer contact.
  const lines=notes.split(/\r?\n/).flatMap(s=>s.split(/\t+/)).map(s=>s.trim()).filter(Boolean);
  const nameLike=(s:string)=>/^[\p{Lu}][\p{L}.'’\-]+(?:\s+[\p{Lu}][\p{L}.'’\-]+){1,3}$/u.test(s)
    &&!/\b(coach|softball|athletics|staff|directory|phone|email|name|title|contact|recruiting|university|college|assistant|head|bio)\b/i.test(s);
  const titleLike=(s:string)=>s.length<=120&&/\b(coach|assistant|pitching|hitting|recruiting coordinator)\b/i.test(s)&&!/@/.test(s);
  const out:ManualCoach[]=[];
  for(let i=0;i+1<lines.length&&out.length<8;i++){
    const name=lines[i],title=lines[i+1];
    if(!nameLike(name)||!titleLike(title))continue;
    let email='',phone='';
    let j=i+2;
    for(;j<lines.length&&j<i+7;j++){
      const item=lines[j];
      if(nameLike(item)&&titleLike(lines[j+1]||''))break;
      // Stop on unrecognized content instead of collecting general page contacts.
      const e=item.match(/^(?:e-?mail\s*:?\s*)?([\w.%+\-]+@[\w.\-]+\.[a-z]{2,})$/i)?.[1];
      const ph=item.match(/^(?:phone\s*:?\s*)?((?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}(?:\s*(?:ext\.?|x)\s*\d{1,6})?)$/i)?.[1];
      if(e&&!email)email=e;
      else if(ph&&!phone)phone=ph;
      else if(!/^(?:e-?mail|phone|n\/a|—|-|view bio|full bio)$/i.test(item))break;
    }
    if(!out.some(c=>normalizedCoachName(c.name)===normalizedCoachName(name)))
      out.push({name,title,role:roleFromTitle(title),email,phone,email_source_confirmed:false,head_coach_override_confirmed:false});
    i=j-1;
  }
  return out;
}

const recoveryFilters=[['all','All attention schools'],['candidate','Ready for review'],['source_found','Staff-page leads'],['navigation_found','Athletics-site leads'],['unresolved','Unresolved'],['no_active','No active coaches'],['has_active','Existing staff, review pending'],['blocked','Access blocked'],['checked','Checked'],['unchecked','Not checked']];
const failureFilters=[['restricted','Access restricted'],['parser','Staff extraction / quality'],['timeout','Timeout'],['no_source','No verified source'],['other','Other failure']];
function recoveryFailure(p:SourcePreview|undefined){
  if(!p)return 'other';
  const evidence=p.checked.map(c=>c.result).join(' ');
  if(/restricted|robots|403|forbidden|access denied|429|401/i.test(evidence))return 'restricted';
  if(/no eligible softball staff|readable page/i.test(evidence))return 'parser';
  if(/time.?out|timed out/i.test(evidence))return 'timeout';
  if(p.status==='no_source'||/no exact member|no official/i.test(evidence))return 'no_source';
  return 'other';
}
const date=(v:string|null)=>v?new Date(v).toLocaleString():'—';
const errorLabel=(r:string)=>({
  quality:'Quality gate',timeout:'Timeout',inactive_program:'Program inactive / discontinued',future_program:'2027–28 relaunch',staff_conflict:'Staff sources conflict',source_access:'Source access review',staff_discovery:'Staff discovery',
  softball_discovery:'Softball discovery',not_found:'Broken link',blocked:'Access blocked',
  manual_verification:'Manual verification',other:'Other'
} as Record<string,string>)[r]||r;

export default function Page(){
  const [d,setD]=useState<any>(null);
  const [division,setDivision]=useState('NCAA D2');
  const currentDivision=useRef(division);
  const [addSchool,setAddSchool]=useState<{id:string;name:string}|null>(null);
  const [divisionRun,setDivisionRun]=useState<{status:string;last_error?:string|null;updated_at?:string}|null>(null);
  const [divisionActionBusy,setDivisionActionBusy]=useState(false);
  const [cleanup,setCleanup]=useState<Cleanup|null>(null);
  const [group,setGroup]=useState('all');
  const [filter,setFilter]=useState('auto');
  const [recoveryFilter,setRecoveryFilter]=useState('all');
  const [failureFilter,setFailureFilter]=useState('all');
  const [batchOpen,setBatchOpen]=useState(false);
  const [batchSelected,setBatchSelected]=useState<Set<string>>(new Set());
  const [batchResults,setBatchResults]=useState<Record<string,string>>({});
  const [batchBusy,setBatchBusy]=useState(false);
  const [expanded,setExpanded]=useState(false);
  const [running,setRunning]=useState(false);
  const [busy,setBusy]=useState(false);
  const [enriching,setEnriching]=useState(false);
  const [backfill,setBackfill]=useState<ContactBackfill|null>(null);
  const [backfillRunning,setBackfillRunning]=useState(false);
  const [backfillError,setBackfillError]=useState('');
  const backfillStop=useRef(false);
  const backfillRunningRef=useRef(false);
  const [recovery,setRecovery]=useState<ContactRecovery|null>(null);
  const [recoveryRunning,setRecoveryRunning]=useState(false);
  const [recoveryError,setRecoveryError]=useState('');
  const [openRecoveryCase,setOpenRecoveryCase]=useState<string|null>(null);
  const recoveryRunningRef=useRef(false);
  const recoveryStop=useRef(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [runStats,setRunStats]=useState({processed:0,imported:0,review:0,blocked:0});
  const stop=useRef(false);
  const diagnoseStop=useRef(false);
  const [diagnosing,setDiagnosing]=useState(false);
  const [diagnostics,setDiagnostics]=useState<QualityDiagnostic[]>([]);
  const [diagnosticTotal,setDiagnosticTotal]=useState(0);
  const [diagnosticError,setDiagnosticError]=useState('');
  const [verifySchool,setVerifySchool]=useState<Exception|null>(null);
  const [verifyUrl,setVerifyUrl]=useState('');
  const [manualUrlOpen,setManualUrlOpen]=useState(false);
  const [reviewOptionsOpen,setReviewOptionsOpen]=useState(false);
  const [completedRecoveryIds,setCompletedRecoveryIds]=useState<Set<string>>(new Set());
  const [skippedRecoveryIds,setSkippedRecoveryIds]=useState<Set<string>>(new Set());
  const [verifyOutcome,setVerifyOutcome]=useState('verified');
  const [verifyHead,setVerifyHead]=useState('');
  const [verifyNotes,setVerifyNotes]=useState('');
  const [verifyConfirmed,setVerifyConfirmed]=useState(false);
  const [verifySaving,setVerifySaving]=useState(false);
  const [verifySaved,setVerifySaved]=useState(false);
  const [verifyError,setVerifyError]=useState('');
  const [verifyResult,setVerifyResult]=useState('');
  const [verifyResultKind,setVerifyResultKind]=useState<'success'|'review'|'queued'>('queued');
  const [sourcePreviews,setSourcePreviews]=useState<Record<string,SourcePreview>>({});
  const [previewDivision,setPreviewDivision]=useState('');
  const [sourceChecking,setSourceChecking]=useState(false);
  const [sourceBatch,setSourceBatch]=useState(false);
  const [sourceProgress,setSourceProgress]=useState({division:'',done:0,total:0,ready:0});
  const [sourceError,setSourceError]=useState('');
  const sourceStop=useRef(false);
  const sourceReviewSequence=useRef(0);
  const reviewBody=useRef<HTMLDivElement>(null);
  const [pasteStaff,setPasteStaff]=useState('');
  const [manualMode,setManualMode]=useState(false);
  const [manualCoaches,setManualCoaches]=useState<ManualCoach[]>([]);
  const [manualConfirmed,setManualConfirmed]=useState(false);
  const [manualNoHeadConfirmed,setManualNoHeadConfirmed]=useState(false);
  const [manualSaving,setManualSaving]=useState(false);
  const [manualError,setManualError]=useState('');
  const [hostEvidenceUrl,setHostEvidenceUrl]=useState('');
  const [hostEvidence,setHostEvidence]=useState<HostEvidence|null>(null);
  const [hostChecking,setHostChecking]=useState(false);
  const [hostApproving,setHostApproving]=useState(false);
  const [hostError,setHostError]=useState('');
  const [hostConfirmed,setHostConfirmed]=useState(false);
  const [hostEditing,setHostEditing]=useState(false);
  const [hostApprovalComplete,setHostApprovalComplete]=useState(false);
  const [manualAccessPreparing,setManualAccessPreparing]=useState(false);

  const load=useCallback(async()=>{
    try{
      const response=await fetch('/api/platform/college-staff-intelligence/status?division='+encodeURIComponent(division),{cache:'no-store'});
      if(!response.ok) throw new Error('Could not load ingestion status');
      const statusData=await response.json();
      if(currentDivision.current!==division)return;
      setD(statusData);
      if(division!=='all'){
        const r=await fetch('/api/platform/college-staff-intelligence/cleanup?division='+encodeURIComponent(division),{cache:'no-store'});
        if(!r.ok) throw new Error('Could not load cleanup workbench');
        const cleanupData=await r.json();
        if(currentDivision.current===division)setCleanup(cleanupData);
      }else setCleanup(null);
    }catch(e){if(currentDivision.current===division)setError(e instanceof Error?e.message:'Could not load status');}
  },[division]);
  useEffect(()=>{void load();const timer=window.setInterval(()=>{void load()},15000);return()=>window.clearInterval(timer)},[load]);
  const loadDivisionRun=useCallback(async()=>{
    if(division!=="JC"&&division!=="NCAA D3"){setDivisionRun(null);return;}
    try{
      const r=await fetch('/api/platform/college-staff-intelligence/division-import/status?division='+encodeURIComponent(division),{cache:'no-store'});
      const data=await r.json();
      if(r.ok&&currentDivision.current===division)setDivisionRun(data);
    }catch{}
  },[division]);
  useEffect(()=>{void loadDivisionRun();const id=window.setInterval(()=>void loadDivisionRun(),15000);return()=>window.clearInterval(id)},[loadDivisionRun]);
  async function divisionAction(action:'start'|'pause'|'resume'){
    setDivisionActionBusy(true);setError('');
    try{
      const r=await fetch('/api/platform/college-staff-intelligence/division-import',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({division,action}),cache:'no-store'
      });
      const data=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(data.error||'Could not update division import');
      setMessage(action==='pause'?'Division import paused. Current school may finish.':
        action==='start'?'Full division queued ('+data.added+' new schools). Scheduled processing will continue automatically.':
        'Division import resumed. Scheduled processing continues automatically.');
      await loadDivisionRun();await load();
    }catch(e){setError(e instanceof Error?e.message:'Division import failed')}
    finally{setDivisionActionBusy(false)}
  }
  const loadBackfill=useCallback(async()=>{
    const r=await fetch('/api/platform/college-staff-intelligence/contact-backfill',{cache:'no-store'});
    const data=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(data.error||'Could not load contact backfill');
    setBackfill(data as ContactBackfill);
    return data as ContactBackfill;
  },[]);
  useEffect(()=>{
    void loadBackfill().catch(e=>setBackfillError(e instanceof Error?e.message:'Could not load backfill'));
    const timer=window.setInterval(()=>{void loadBackfill().catch(()=>{})},15000);
    return()=>window.clearInterval(timer);
  },[loadBackfill]);
  const loadRecovery=useCallback(async()=>{
    const r=await fetch('/api/platform/college-staff-intelligence/contact-recovery',{cache:'no-store'});
    const data=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(data.error||'Could not load contact recovery');
    setRecovery(data as ContactRecovery);
    return data as ContactRecovery;
  },[]);
  useEffect(()=>{
    void loadRecovery().catch(e=>setRecoveryError(e instanceof Error?e.message:'Could not load contact recovery'));
    const timer=window.setInterval(()=>{void loadRecovery().catch(()=>{})},15000);
    return()=>window.clearInterval(timer);
  },[loadRecovery]);

  useEffect(()=>{
    if(!verifySchool)return;
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!verifySaving&&!manualSaving&&!hostApproving&&!hostChecking)setVerifySchool(null);};
    document.addEventListener('keydown',escape);
    const previous=document.body.style.overflow;document.body.style.overflow='hidden';
    return()=>{document.removeEventListener('keydown',escape);document.body.style.overflow=previous;};
  },[verifySchool,verifySaving,manualSaving,hostApproving,hostChecking]);

  const [excludedSchools,setExcludedSchools]=useState<Array<{college_id:string,reason:string,colleges?:{name:string,division:string}|null}>>([]);
  const [exclusionError,setExclusionError]=useState('');
  const [exclusionSaving,setExclusionSaving]=useState('');
  const refreshExclusions=useCallback(async()=>{
    const r=await fetch('/api/platform/college-staff-intelligence/exclusions',{cache:'no-store'});
    if(r.ok){const data=await r.json();setExcludedSchools(data.schools||[]);}
  },[]);
  useEffect(()=>{void refreshExclusions()},[refreshExclusions]);
  async function changeExclusion(id:string,name:string,action:'inactive_program'|'excluded'|'restore'){
    const prompt=action==='restore'?'Restore '+name+' to the recruiting database?':action==='inactive_program'?'Mark '+name+' softball inactive and stop staff imports? Historical recruiting data will remain.':'Exclude '+name+' from new recruiting and staff imports? Historical data will remain.';
    if(!window.confirm(prompt))return;
    setExclusionSaving(id);setExclusionError('');
    try{
      const r=await fetch('/api/platform/college-staff-intelligence/exclusions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({college_id:id,action})});
      const data=await r.json();
      if(!r.ok)throw new Error(data.error||'Could not update school');
      await Promise.all([load(),refreshExclusions()]);
    }catch(e){setExclusionError(e instanceof Error?e.message:'Could not update school');}
    finally{setExclusionSaving('');}
  }

  function eligibleRecovery(school:Exception){
    return school.status==='review'&&!['inactive_program','future_program'].includes(school.reason)||
      school.status==='blocked'&&school.reason==='blocked';
  }
  function draftRows(candidate?:SourceCandidate):ManualCoach[]{
    return candidate?.coaches.map(c=>({...c,email_source_confirmed:false,head_coach_override_confirmed:false}))||[];
  }
  useEffect(()=>{
    if(division==='all')return;
    let cancelled=false;
    void fetch('/api/cron/college-softball-staff',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
      body:JSON.stringify({recovery_previews:true,division})}).then(async r=>{
      if(!r.ok)throw new Error('Saved recovery results could not be loaded');
      const data=await r.json();
      if(!cancelled){setPreviewDivision(division);setSourcePreviews(previous=>{const merged={...previous};for(const [id,preview] of Object.entries(data.previews||{}) as [string,SourcePreview][]){if(!merged[id]?.checked_at||Date.parse(preview.checked_at||'')>=Date.parse(merged[id].checked_at||''))merged[id]=preview;}return merged;});}
    }).catch(()=>{if(!cancelled)setSourceError('Saved recovery results could not be loaded. You can still scan schools.')});
    return()=>{cancelled=true;sourceStop.current=true;};
  },[division]);
  async function fetchSourcePreview(school:Exception,targetStatus?:string){
    const r=await fetch('/api/cron/college-softball-staff',{
      method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
      body:JSON.stringify({preview_attention_staff:true,college_id:school.college_id,target_status:targetStatus})
    });
    const data=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(data.error||'Source recovery failed');
    setSourcePreviews(previous=>({...previous,[school.college_id]:data as SourcePreview}));
    return data as SourcePreview;
  }
  async function checkBlockedSource(){
    if(!verifySchool||sourceChecking||sourceBatch)return;
    setSourceChecking(true);setSourceError('');
    try{
      const data=await fetchSourcePreview(verifySchool);
      const lead=data.candidates[0]?.source_url||data.leads?.find(isCoachingLead);
      if(lead&&!verifySchool.verification?.source_url){setVerifyUrl(lead);setVerifyConfirmed(false);}
      const candidate=data.candidates.find(c=>c.source_url===(verifySchool.verification?.source_url||lead));
      if(candidate){setManualCoaches(draftRows(candidate));if(!verifySchool.verification?.head_coach_name)setVerifyHead(candidate.coaches.find(c=>c.role==='head_coach')?.name||'');}
    }catch(e){setSourceError(e instanceof Error?e.message:'Source recovery failed')}
    finally{setSourceChecking(false)}
  }
  async function scanAttentionSources(target?:Exception[]){
    if(sourceBatch||sourceChecking||previewDivision!==division)return;
    // Resume the current division without repeating recently checked schools.
    const schools=attentionRecoverySchools.filter(s=>sourcePreviews[s.college_id]?.status!=='candidate'&&(!sourcePreviews[s.college_id]?.checked_at||
      Date.now()-Date.parse(sourcePreviews[s.college_id].checked_at!)>86400000));
    const work=target??(schools.length?schools:attentionRecoverySchools.filter(s=>sourcePreviews[s.college_id]?.status!=='candidate'));
    setSourceBatch(true);sourceStop.current=false;setSourceError('');
    setSourceProgress({division,done:0,total:work.length,ready:0});
    let index=0;
    async function worker(){
      while(!sourceStop.current&&index<work.length){
        const school=work[index++];
        let ready=false;
        try{const result=await fetchSourcePreview(school,target?sourcePreviews[school.college_id]?.status:undefined);ready=result.status==='candidate';}
        catch(e){setSourceError(e instanceof Error?e.message:'Source recovery failed; saved results preserved')}
        finally{setSourceProgress(p=>({...p,done:p.done+1,ready:p.ready+Number(ready)}))}
      }
    }
    try{await Promise.all([worker(),worker()]);}finally{setSourceBatch(false)}
  }
  function isCoachingLead(url:string){
    try{return /\/sports\/(?:sball|softball)\/(?:coaches|roster)(?:\/|$)|\/staff-directory(?:\/|$)|\/athletics\/coaches(?:\/|$)/i.test(new URL(url).pathname)}catch{return false}
  }
  function openVerify(school:Exception,suggestion?:QualityDiagnostic){
    setVerifySchool(school);setSourceError('');setPasteStaff('');setManualUrlOpen(false);setReviewOptionsOpen(false);
    // An inspection is a read-only parser preview, not an approval. Prefill the
    // inspected source to save typing; the Super Owner still opens and confirms it.
    const candidate=suggestion?.source_url?.startsWith('https://')
      ?suggestion.source_url:null;
    const navigation=school.staff_navigation_url;
    const preferred=candidate&&navigation&&candidate.split('#')[0]===navigation.split('#')[0]
      ?navigation:candidate;
    // A saved human-reviewed source takes precedence over any stale parser preview.
    const preview=sourcePreviews[school.college_id];
    const lead=preview?.candidates[0]?.source_url||preview?.leads?.find(isCoachingLead);
    const savedStaff=school.verification?.source_url||lead||preferred||navigation||school.staff_url||'';
    const initialUrl=eligibleRecovery(school)?(school.verification?.source_url||lead||preferred||[navigation,school.staff_url].find(u=>u&&isCoachingLead(u))||''):(savedStaff||school.softball_url||'');
    setVerifyUrl(initialUrl);
    const sequence=++sourceReviewSequence.current;
    if(eligibleRecovery(school)&&!preview&&!sourceBatch&&!sourceChecking){
      setSourceChecking(true);
      void fetchSourcePreview(school).then(data=>{
        if(sequence!==sourceReviewSequence.current)return;
        const discovered=data.candidates[0]?.source_url||data.leads?.find(isCoachingLead);
        if(discovered&&!school.verification?.source_url)setVerifyUrl(current=>current===initialUrl?discovered:current);
        const selected=data.candidates.find(c=>c.source_url===(school.verification?.source_url||discovered));
        if(selected){setManualCoaches(draftRows(selected));if(!school.verification?.head_coach_name)setVerifyHead(selected.coaches.find(c=>c.role==='head_coach')?.name||'');}
      }).catch(e=>{if(sequence===sourceReviewSequence.current)setSourceError(e instanceof Error?e.message:'Source recovery failed')})
        .finally(()=>setSourceChecking(false));
    }
    setVerifyOutcome(suggestion?'verified':school.verification?.outcome||'verified');
    const suggestedHeads=suggestion?.coaches.filter(c=>c.role==='head_coach')||[];
    setVerifyHead(school.verification?.head_coach_name||
      (preview?.candidates.find(c=>c.source_url===initialUrl)?.coaches.find(c=>c.role==='head_coach')?.name|| (suggestedHeads.length===1?suggestedHeads[0].name:'')));
    setVerifyNotes(school.verification?.notes||'');
    setVerifyConfirmed(false);setVerifySaved(false);setVerifyError('');setVerifyResult('');
    setVerifyResultKind('queued');
    const needsManual=school.verification?.outcome==='verified'&&school.verification?.recheck_status==='needs_review';
    setManualMode(Boolean(needsManual));
    const fromNotes=staffFromSavedNotes(school.verification?.notes||'');
    const prepared=draftRows(preview?.candidates.find(c=>c.source_url===initialUrl));
    setManualCoaches(prepared.length?prepared:fromNotes.length?fromNotes:school.verification?.head_coach_name?[
      {name:school.verification.head_coach_name,title:'Head Softball Coach',role:'head_coach',email:'',email_source_confirmed:false,head_coach_override_confirmed:false}
    ]:[]);
    setManualConfirmed(false);setManualNoHeadConfirmed(false);setManualError('');
    setHostEvidenceUrl('');setHostEvidence(null);setHostError('');
    setHostChecking(false);setHostApproving(false);setHostConfirmed(false);setHostEditing(false);
    setHostApprovalComplete(false);setManualAccessPreparing(false);
  }
  async function saveVerification(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!verifySchool||verifySaving||verifySaved||sourceChecking)return;
    if(verifyOutcome==='verified'&&!verifyUrl.trim()){setVerifyError('No official staff source selected.');return;}
    if(verifyOutcome!=='inactive_program'&&(running||busy||diagnosing||enriching||backfillRunning||recoveryRunning)){
      setVerifyError('Another pipeline task is running. Finish or stop it before saving this verification.');
      return;
    }
    if((verifyOutcome==='verified'||verifyOutcome==='inactive_program')&&!verifyConfirmed){
      setVerifyError('Check the official-source confirmation box before saving.');
      document.getElementById('verify-confirmation')?.scrollIntoView({behavior:'smooth',block:'center'});
      return;
    }
    setVerifySaving(true);setVerifyError('');setVerifyResult('');
    try{
      const manualOnly=verifySchool.status==='blocked'&&verifySchool.reason==='blocked'
        &&verifyOutcome==='verified';
      const reuseSaved=manualOnly&&verifySchool.verification?.outcome==='verified'
        &&verifySchool.verification.source_url===verifyUrl
        &&(verifySchool.verification.head_coach_name||'')===verifyHead
        &&(verifySchool.verification.notes||'')===verifyNotes;
      const response=await fetch('/api/platform/college-staff-intelligence/verify',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({college_id:verifySchool.college_id,outcome:verifyOutcome,
          source_url:verifyUrl,head_coach_name:verifyOutcome==='verified'?verifyHead:'',
          notes:verifyNotes,confirmed_official:verifyConfirmed,
          manual_only:manualOnly,reuse_saved:reuseSaved}),cache:'no-store'
      });
      const saved=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(saved.error||'Could not save source verification');
      // A successful POST is persisted even if a subsequent recheck or refresh fails.
      // Lock the form to prevent accidental duplicate verifications and imports.
      setVerifySaved(true);
      if(typeof saved.source_url==='string')setVerifyUrl(saved.source_url);
      setVerifyResult((saved.anchor_preserved?'Your # section link was preserved for future navigation. ':'')+
        (saved.message||'Verification saved.'));
      setVerifyResultKind(saved.recheck_status==='host_review'||saved.recheck_status==='needs_review'?'review':'queued');
      if(saved.recheck_status==='needs_review'&&manualOnly){
        const selected=sourcePreviews[verifySchool.college_id]?.candidates.find(c=>c.source_url===(saved.source_url||verifyUrl));
        const fromNotes=selected?selected.coaches.map(c=>({...c,email_source_confirmed:false,head_coach_override_confirmed:false})):staffFromSavedNotes(verifyNotes);
        setManualCoaches(fromNotes.length?fromNotes:verifyHead.trim()?[
          {name:verifyHead.trim(),title:'Head Softball Coach',role:'head_coach',email:'',email_source_confirmed:false,head_coach_override_confirmed:false}
        ]:[]);
        setManualMode(true);setManualConfirmed(false);
      }
      await load();
      if(saved.should_recheck){
        // Process exactly the verified school; never run the entire pending queue.
        try{
          const check=await fetch('/api/cron/college-softball-staff',{
            method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({bootstrap:true,division,college_id:verifySchool.college_id,limit:1}),cache:'no-store'
          });
          const checked=await check.json().catch(()=>({}));
          if(!check.ok)throw new Error(checked.error||'Automatic check could not finish');
          const result=(checked.results||[])[0];
          if(result?.status==='ok'){
            setVerifyResult('Source passed the coaching quality gates. '+result.coaches+' coach candidates processed; the school is now imported.');
            setVerifyResultKind('success');
          setCompletedRecoveryIds(previous=>new Set(previous).add(verifySchool.college_id));
          }else if(result){
            const selected=sourcePreviews[verifySchool.college_id]?.candidates.find(c=>c.source_url===(saved.source_url||verifyUrl));
            const fromNotes=selected?draftRows(selected):staffFromSavedNotes(verifyNotes);
            if(fromNotes.length)setManualCoaches(fromNotes);
            setManualMode(true);
            setManualConfirmed(false);
            setVerifyResult('Source saved, but automated import was stopped for review: '+(result.error||'Quality gate not passed'));
            setVerifyResultKind('review');
          }else{
            setVerifyResult('Source saved. Recheck is still pending; use Process Queued if it does not finish.');
            setVerifyResultKind('queued');
          }
        }catch(e){
          setVerifyResult('Source saved and queued, but the automatic check did not finish: '+
            (e instanceof Error?e.message:'Unknown error')+'. You can process the pending school from this page.');
          setVerifyResultKind('review');
        }
        await load();
      }
    }catch(e){setVerifyError(e instanceof Error?e.message:'Could not save verification');}
    finally{setVerifySaving(false);}
  }



  async function checkHostEvidence(){
    if(!verifySchool||hostChecking||hostApproving)return;
    setHostChecking(true);setHostError('');setHostEvidence(null);setHostConfirmed(false);
    try{
      const response=await fetch('/api/platform/college-staff-intelligence/host-review',{
        method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
        body:JSON.stringify({action:'check',college_id:verifySchool.college_id,
          evidence_url:hostEvidenceUrl})
      });
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||'Could not check the university link');
      setHostEvidence(data as HostEvidence);
    }catch(e){setHostError(e instanceof Error?e.message:'Official university link check failed');}
    finally{setHostChecking(false);}
  }
  async function validateSavedStaffSource(){
    if(!verifySchool||!hostConfirmed||hostApproving)return;
    if(running||busy||diagnosing||enriching||backfillRunning||recoveryRunning){
      setHostError('Wait for the other pipeline task to finish.');return;
    }
    setHostApproving(true);setHostError('');
    try{
      const response=await fetch('/api/platform/college-staff-intelligence/host-review',{
        method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
        body:JSON.stringify({action:'validate_saved',college_id:verifySchool.college_id,
          source_url:activeVerification?.source_url,confirmed_approval:true})
      });
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||'Saved coaching source validation could not start');
      setHostApprovalComplete(true);
      setVerifySaved(true);setVerifyResultKind('queued');
      setVerifyResult('Using your exact saved coaching URL. Running the one-school softball staff quality check…');
      await load();
      // Only this school, never the full ingestion queue.
      try{
        const check=await fetch('/api/cron/college-softball-staff',{
          method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
          body:JSON.stringify({bootstrap:true,division,college_id:verifySchool.college_id,limit:1})
        });
        const checked=await check.json().catch(()=>({}));
        if(!check.ok)throw new Error(checked.error||'Automatic recheck failed');
        const result=(checked.results||[])[0];
        if(result?.status==='ok'){
          setVerifyResult('Saved coaching page passed the softball staff quality gates; '+result.coaches+' coaches processed and school imported.');
          setVerifyResultKind('success');
          setCompletedRecoveryIds(previous=>new Set(previous).add(verifySchool.college_id));
        }else if(result){
          setVerifyResult('Saved coaching page was checked, but staff needs review: '+(result.error||'Quality gate not passed')+'. Review the coaches on the saved page and use the manual fallback if needed.');
          setVerifyResultKind('review');
        }else{
          setVerifyResult('Saved coaching page queued for a targeted check; Process Queued can finish it.');
          setVerifyResultKind('queued');
        }
      }catch(e){
        setVerifyResult('Saved coaching page queued. Targeted recheck did not finish: '+
          (e instanceof Error?e.message:'Unknown error')+'. Use Process Queued; the saved URL remains confirmed.');
        setVerifyResultKind('review');
      }
      await load();
    }catch(e){setHostError(e instanceof Error?e.message:'Saved coaching source validation failed');}
    finally{setHostApproving(false);}
  }


  async function continueSavedAccessReview(){
    if(!verifySchool||manualAccessPreparing||hostApproving||verifySaving)return;
    const saved=cleanup?.exceptions.find(s=>s.college_id===verifySchool.college_id)?.verification
      ||verifySchool.verification;
    if(!saved?.source_url||saved.outcome!=='verified')return;
    if(running||busy||diagnosing||enriching||backfillRunning||recoveryRunning){
      setVerifyError('Finish the other pipeline task first.');return;
    }
    setManualAccessPreparing(true);setVerifyError('');
    try{
      const response=await fetch('/api/platform/college-staff-intelligence/verify',{
        method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
        body:JSON.stringify({college_id:verifySchool.college_id,outcome:'verified',
          source_url:saved.source_url,head_coach_name:saved.head_coach_name||'',
          notes:saved.notes||'',confirmed_official:true,manual_only:true,reuse_saved:true})
      });
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||'Could not open saved staff review');
      if(data.recheck_status!=='needs_review')
        throw new Error('Saved source is not ready for manual coaching staff review');
      const fromNotes=staffFromSavedNotes(saved.notes||'');
      setManualCoaches(fromNotes.length?fromNotes:saved.head_coach_name?[
        {name:saved.head_coach_name,title:'Head Softball Coach',role:'head_coach',email:'',email_source_confirmed:false,head_coach_override_confirmed:false}
      ]:[]);
      setVerifyUrl(saved.source_url);setVerifyOutcome('verified');
      setManualMode(true);setManualConfirmed(false);
      setHostApprovalComplete(false);setVerifySaved(true);
      setVerifyResultKind('review');
      setVerifyResult('The saved official source is ready for manual coaching staff review. Confirm each name, role and any email before importing. No coaches have been changed.');
      await load();
    }catch(e){setVerifyError(e instanceof Error?e.message:'Could not open manual review');}
    finally{setManualAccessPreparing(false);}
  }

  async function importManuallyVerifiedStaff(){
    if(!verifySchool||!manualConfirmed||manualSaving||!canManualImport)return;
    const hosts=[...(verifySchool.email_hosts||[]),sourceHost(verifyUrl)].filter(Boolean);
    const head=manualCoaches.find(c=>c.role==='head_coach');
    const headCount=manualCoaches.filter(c=>c.role==='head_coach').length;
    if(headCount>1||(headCount===0&&!manualNoHeadConfirmed)){
      setManualError(headCount>1?'Multiple head coaches require separate review':'Confirm no head coach is listed on the official softball staff page.');return;
    }
    const savedHead=cleanup?.exceptions.find(s=>s.college_id===verifySchool.college_id)?.verification?.head_coach_name
      ||verifySchool.verification?.head_coach_name||'';
    if(head&&savedHead&&normalizedCoachName(head.name)!==normalizedCoachName(savedHead)
      &&!head.head_coach_override_confirmed){
      setManualError('Confirm the corrected head coach against the official staff page before importing.');return;
    }
    if(manualCoaches.some(c=>needsEmailSourceConfirmation(c.email,hosts)&&!c.email_source_confirmed)){
      setManualError('Confirm each different-domain email against the official staff page before importing.');return;
    }
    if(running||busy||diagnosing||enriching||backfillRunning||recoveryRunning){
      setManualError('Wait for the other pipeline task to finish.');return;
    }
    setManualSaving(true);setManualError('');
    try{
      const response=await fetch('/api/platform/college-staff-intelligence/manual-staff',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({college_id:verifySchool.college_id,
          source_url:verifyUrl,coaches:manualCoaches,confirmed_staff_review:true,
          no_head_coach_listed_confirmed:headCount===0&&manualNoHeadConfirmed}),cache:'no-store'
      });
      const saved=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(saved.error||'Manual staff import failed');
      setVerifySaved(true);setManualMode(false);setManualConfirmed(false);setManualNoHeadConfirmed(false);
      setVerifyResultKind('success');
          setCompletedRecoveryIds(previous=>new Set(previous).add(verifySchool.college_id));
      setVerifyResult('Your official-source verification was already saved. '+
        saved.coaches+' manually verified coaches are now imported ('+
        saved.created+' new, '+saved.updated+' existing). Official-source audit snapshots were recorded.'+
        (saved.head_coach_follow_up_required?' No head coach was listed on the official page; this gap was recorded for follow-up.':''));
      await load();
    }catch(e){setManualError(e instanceof Error?e.message:'Manual staff import failed');}
    finally{setManualSaving(false);}
  }

  async function runQueue(){
    if(backfillRunning)return;
    setRunning(true);stop.current=false;setError('');setMessage('Processing queued schools, one at a time. Keep this page open.');
    let processed=0,imported=0,review=0,blocked=0;
    try{
      for(let i=0;i<500&&!stop.current;i++){
        const response=await fetch('/api/cron/college-softball-staff',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({bootstrap:true,division,limit:1}),cache:'no-store'
        });
        const data=await response.json().catch(()=>({}));
        if(!response.ok) throw new Error(data.error||'Ingestion request failed');
        if(!data.processed) break;
        processed+=data.processed;
        for(const result of data.results||[]){
          if(result.status==='ok') imported++;
          else if(/403|robots/i.test(result.error||'')) blocked++;
          else review++;
        }
        setRunStats({processed,imported,review,blocked});
        setMessage('Processed '+processed+' schools · '+imported+' imported · '+review+' review · '+blocked+' blocked');
        if(i%3===0) await load();
      }
      setMessage((stop.current?'Stopped after the current school. ':'Batch finished. ')+
        processed+' processed · '+imported+' imported · '+review+' review · '+blocked+' blocked.');
    }catch(e){setError(e instanceof Error?e.message:'Ingestion stopped unexpectedly');}
    finally{setRunning(false);await load();}
  }


  async function enrichCoachContacts(){
    if(running||busy||diagnosing||verifySaving||enriching||backfillRunning)return;
    setEnriching(true);setBusy(true);setError('');setMessage('Checking queued individual coach bios for missing contact details…');
    try{
      const response=await fetch('/api/cron/college-softball-staff',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({profile_enrichment:true,division,limit:3}),cache:'no-store'
      });
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||'Coach contact enrichment failed');
      const results=Array.isArray(data.results)?data.results:[];
      const enriched=results.filter((x:{status:string})=>x.status==='enriched').length;
      const missing=results.filter((x:{status:string})=>x.status==='no_email').length;
      const failed=results.filter((x:{status:string})=>x.status==='error'||x.status==='blocked').length;
      const emails=results.filter((x:any)=>x.added_email).length,phones=results.filter((x:any)=>x.added_phone).length,xAccounts=results.filter((x:any)=>x.added_x).length;
      setMessage(data.processed
        ?'Contact-only check complete: '+enriched+' coach profiles enriched, '+missing+' with no new published contact, '+failed+' need review. Added '+emails+' emails, '+phones+' phones, '+xAccounts+' coach X profiles. Existing contact fields were preserved. Run again to check the next group.'
        :'No coach profiles are currently queued for contact enrichment.');
      await load();
    }catch(e){setError(e instanceof Error?e.message:'Could not enrich coach contacts');}
    finally{setEnriching(false);setBusy(false);}
  }

  async function diagnoseQuality(){
    if(division==='all'||running||busy||diagnosing||backfillRunning)return;
    diagnoseStop.current=false;
    setDiagnosing(true);setDiagnosticError('');setDiagnostics([]);setDiagnosticTotal(0);
    let offset=0;
    try{
      for(let i=0;i<100&&!diagnoseStop.current;i++){
        const response=await fetch('/api/cron/college-softball-staff',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({diagnose_quality:true,division,offset,limit:3}),cache:'no-store'
        });
        const data=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(data.error||'Quality gate inspection failed');
        if(diagnoseStop.current)break;
        setDiagnosticTotal(data.total||0);
        setDiagnostics(prev=>[...prev,...(data.results||[])]);
        if(data.next_offset===null||data.next_offset===undefined)break;
        if(data.next_offset<=offset)throw new Error('Inspection did not advance');
        offset=data.next_offset;
      }
    }catch(e){setDiagnosticError(e instanceof Error?e.message:'Could not inspect quality gate sources');}
    finally{setDiagnosing(false);}
  }
  async function requeue(){
    if(division==='all'||running||busy||diagnosing||backfillRunning)return;
    setBusy(true);setError('');setMessage('');
    try{
      const response=await fetch('/api/platform/college-staff-intelligence/cleanup',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'requeue_reviews',division,group})
      });
      const data=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(data.error||'Could not requeue schools');
      await load();
      if(data.requeued){setMessage('Requeued '+data.requeued+' review schools. Starting cleanup…');void runQueue();}
      else setMessage('No review schools matched this group.');
    }catch(e){setError(e instanceof Error?e.message:'Could not requeue schools');}
    finally{setBusy(false);}
  }

  async function contactBackfillAction(action:'start'|'resume'|'pause'){
    const response=await fetch('/api/platform/college-staff-intelligence/contact-backfill',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action}),cache:'no-store'
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.error||'Could not '+action+' contact backfill');
    setBackfill(data as ContactBackfill);
    return data as ContactBackfill;
  }

  async function runContactBackfill(action:'start'|'resume'|'continue'){
    if(backfillRunningRef.current||running||busy||diagnosing||verifySaving||enriching||recoveryRunning)return;
    backfillRunningRef.current=true;backfillStop.current=false;setBackfillRunning(true);setBackfillError('');
    try{
      const initial=action==='continue'?await loadBackfill():await contactBackfillAction(action);
      if(!initial.run||initial.run.status!=='running')return;
      const runId=initial.run.id;
      // Requests are bounded to 3 coaches and run sequentially. The progress
      // survives a page refresh, and the browser can resume without rechecking.
      for(let i=0;i<1000&&!backfillStop.current;i++){
        const response=await fetch('/api/cron/college-softball-staff',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({profile_enrichment:true,backfill_run_id:runId,limit:3}),cache:'no-store'
        });
        const data=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(data.error||'Contact batch failed');
        const current=await loadBackfill();
        if(current.run?.status!=='running')break;
        if((current.progress?.pending||0)===0&&(current.progress?.processing||0)===0)break;
        if(!data.processed){
          setBackfillError('No coach was claimed in this batch. Processing stopped safely; use Continue Backfill to retry.');
          break;
        }
        if(i%5===0)await load();
      }
      await loadBackfill();await load();
    }catch(e){
      setBackfillError(e instanceof Error?e.message:'Backfill stopped. Progress was saved; you can continue.');
    }finally{backfillRunningRef.current=false;setBackfillRunning(false);}
  }

  async function pauseContactBackfill(){
    backfillStop.current=true;
    try{await contactBackfillAction('pause');}
    catch(e){setBackfillError(e instanceof Error?e.message:'Could not pause backfill');}
  }

  async function runContactRecovery(){
    if(recoveryRunningRef.current||backfillRunning||running||busy||diagnosing||verifySaving||enriching)return;
    recoveryRunningRef.current=true;recoveryStop.current=false;
    setRecoveryRunning(true);setRecoveryError('');
    try{
      for(let i=0;i<24&&!recoveryStop.current;i++){
        const before=await loadRecovery();
        if(before.pending===0)break;
        const response=await fetch('/api/cron/college-softball-staff',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({contact_recovery:true,limit:2}),cache:'no-store'
        });
        const data=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(data.error||'Contact exception recovery request failed');
        const current=await loadRecovery();
        if(current.pending===0)break;
        if(!data.processed){
          setRecoveryError('No profile was claimed. The queue is saved; refresh before continuing.');
          break;
        }
        if(i%4===0)await load();
      }
      await loadRecovery();await load();
    }catch(e){
      setRecoveryError(e instanceof Error?e.message:'Recovery interrupted. Saved progress is safe; retry the remaining profiles.');
    }finally{recoveryRunningRef.current=false;setRecoveryRunning(false);}
  }
  const recoveryReview=(recovery?.cases||[]).filter(x=>['needs_review','error','blocked'].includes(x.status));
  const recoveryFinished=recovery?recovery.total-recovery.pending-recovery.processing:0;

  // Keep the guided verification list in sync with live queue status so schools
  // already imported disappear after the successful targeted recheck.
  const hostCases=(cleanup?.exceptions||[]).filter(s=>s.status==='review'&&
    s.verification?.outcome==='verified'&&s.verification.recheck_status==='host_review');
  const manualCases=(cleanup?.exceptions||[]).filter(s=>s.status==='review'&&
    s.verification?.outcome==='verified'&&s.verification.recheck_status==='needs_review');
  const activeVerification=cleanup?.exceptions.find(s=>s.college_id===verifySchool?.college_id)?.verification
    ||verifySchool?.verification;
  const needsHostApproval=Boolean(activeVerification?.outcome==='verified'
    &&activeVerification.recheck_status==='host_review'&&
    verifyUrl===activeVerification.source_url);
  const canManualImport=Boolean(verifySchool&&verifyOutcome==='verified'&&
    activeVerification?.outcome==='verified'&&activeVerification.recheck_status==='needs_review'&&
    verifyUrl===activeVerification.source_url);
  const activeSourcePreview=verifySchool?sourcePreviews[verifySchool.college_id]:undefined;
  const staffStep=canManualImport&&manualMode;
  const selectedRecoveryCandidate=activeSourcePreview?.candidates.find(c=>c.source_url===verifyUrl);
  const compactRecovery=Boolean(selectedRecoveryCandidate&&verifyOutcome==='verified'&&!verifySaved&&!staffStep&&!needsHostApproval&&!reviewOptionsOpen&&!manualUrlOpen);
  const sourceUnresolved=Boolean(verifySchool&&eligibleRecovery(verifySchool)&&!verifyUrl&&!manualUrlOpen&&!verifySaved);
  useEffect(()=>{reviewBody.current?.scrollTo({top:0});},[staffStep,verifySchool?.college_id,verifyResultKind]);

  const manualEmailHosts=[...(verifySchool?.email_hosts||[]),sourceHost(verifyUrl)].filter(Boolean);
  const hasUnconfirmedEmail=manualCoaches.some(c=>needsEmailSourceConfirmation(c.email,manualEmailHosts)&&!c.email_source_confirmed);
  const manualHead=manualCoaches.find(c=>c.role==='head_coach');
  const manualHeadCount=manualCoaches.filter(c=>c.role==='head_coach').length;
  const needsNoHeadConfirmation=manualHeadCount===0&&manualCoaches.length>0;
  const hasUnconfirmedNoHead=needsNoHeadConfirmation&&!manualNoHeadConfirmed;
  const hasMultipleManualHeads=manualHeadCount>1;
  const savedHeadName=activeVerification?.head_coach_name||'';
  const hasHeadConflict=Boolean(savedHeadName.trim()&&manualHead&&normalizedCoachName(savedHeadName)!==normalizedCoachName(manualHead.name));
  const hasUnconfirmedHeadConflict=hasHeadConflict&&!manualHead?.head_coach_override_confirmed;
  // Diagnostics are read-only snapshots. Render only schools still in the
  // live quality-gate review queue, never imported or blocked history.
  const activeQuality=diagnostics.filter(x=>(cleanup?.exceptions||[])
    .some(s=>s.college_id===x.college_id&&s.status==='review'&&s.reason==='quality'));
  const manualQuality=activeQuality.filter(x=>(cleanup?.exceptions||[])
    .some(s=>s.college_id===x.college_id&&s.verification?.outcome==='verified'
      &&s.verification.recheck_status==='needs_review'));
  const readyQuality=activeQuality.filter(x=>x.status==='candidate'
    &&!manualQuality.some(s=>s.college_id===x.college_id)
    &&[x.source_url,cleanup?.exceptions.find(s=>s.college_id===x.college_id)?.staff_url]
      .some(url=>url?.startsWith('https://')));
  const investigatedQuality=activeQuality.length-readyQuality.length-manualQuality.length;
  const hiddenQuality=diagnostics.length-activeQuality.length;
  const orderedQuality=[...activeQuality].sort((a,b)=>
    Number(readyQuality.some(x=>x.college_id===b.college_id))
    -Number(readyQuality.some(x=>x.college_id===a.college_id))
    ||a.name.localeCompare(b.name));
  const nextQuality=verifySchool
    ?orderedQuality.find(x=>x.college_id!==verifySchool.college_id):null;
  function reviewQualitySource(item:QualityDiagnostic){
    const school=cleanup?.exceptions.find(x=>x.college_id===item.college_id&&x.status==='review');
    if(school)openVerify(school,item);
  }
  // Selecting a retry issue also filters the review list for human inspection.
  // Filtering alone does not requeue or import anything.
  const reviewCount=cleanup?.summary.review||0;
  const blockedCount=cleanup?.summary.blocked||0;
  const selectedFilter=filter==='auto'?(reviewCount>0?'review':blockedCount>0?'blocked':'review'):filter;
  const attentionRecoverySchools=(cleanup?.exceptions||[]).filter(eligibleRecovery);
  const accessBlockedSchools=attentionRecoverySchools.filter(s=>s.status==='blocked');
  const readyRecoverySchools=attentionRecoverySchools.filter(s=>sourcePreviews[s.college_id]?.status==='candidate'&&!completedRecoveryIds.has(s.college_id));
  function matchesRecovery(s:Exception,key:string){
    if(key==='all')return true;
    if(!eligibleRecovery(s))return false;
    const p=sourcePreviews[s.college_id];
    if(key==='no_active')return s.active_coach_count===0;
    if(key==='has_active')return (s.active_coach_count||0)>0;
    if(key==='blocked')return s.status==='blocked';
    if(key==='checked'||key==='unchecked')return Boolean(p?.checked_at)===(key==='checked');
    if(key==='unresolved')return ['manual','no_source','error'].includes(p?.status||'');
    return p?.status===key;
  }
  const filteredRecovery=attentionRecoverySchools.filter(s=>matchesRecovery(s,recoveryFilter)&&(failureFilter==='all'||recoveryFailure(sourcePreviews[s.college_id])===failureFilter));
  const exceptions=(cleanup?.exceptions||[]).filter(x=>(selectedFilter==='all'||x.status===selectedFilter)&&(selectedFilter!=='review'||group==='all'||x.reason===group)&&matchesRecovery(x,recoveryFilter)&&(failureFilter==='all'||recoveryFailure(sourcePreviews[x.college_id])===failureFilter));
  const shown=expanded?exceptions:exceptions.slice(0,25);
  const batchEligible=readyRecoverySchools.filter(s=>{
    const p=sourcePreviews[s.college_id],c=p?.candidates[0];
    return s.status==='review'&&!s.verification&&s.active_coach_count===0&&!/inactive|discontinued|relaunch|403|forbidden|robots|access denied|program status|staff conflict|source access/i.test(s.last_error||'')&&Boolean(p?.checked_at&&c&&!c.partial_directory&&c.coaches.length>=1&&c.coaches.length<=8&&c.coaches.filter(x=>x.role==='head_coach').length===1&&!c.missing_existing.length);
  });
  function filterRecovery(key:string){
    setRecoveryFilter(key);setFailureFilter('all');setFilter('all');setGroup('all');setExpanded(false);
    document.getElementById('college-staff-attention')?.scrollIntoView({behavior:'smooth',block:'start'});
  }
  async function approveBatch(){
    if(batchBusy||running||busy||sourceBatch||sourceChecking||diagnosing||verifySaving||manualSaving||hostApproving)return;
    const selected=batchEligible.filter(s=>batchSelected.has(s.college_id));
    setBatchBusy(true);
    for(const s of selected){
      const p=sourcePreviews[s.college_id],c=p.candidates[0];
      let saved=false;
      try{
        const r=await fetch('/api/platform/college-staff-intelligence/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({college_id:s.college_id,outcome:'verified',confirmed_official:true,source_url:c.source_url,batch_preview_checked_at:p.checked_at}),cache:'no-store'});
        const data=await r.json();if(!r.ok)throw new Error(data.error||'Approval failed');
        saved=true;
        setBatchResults(prev=>({...prev,[s.college_id]:'Approved; quality check queued'}));
        setBatchSelected(prev=>{const next=new Set(prev);next.delete(s.college_id);return next;});
        const check=await fetch('/api/cron/college-softball-staff',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({bootstrap:true,division,college_id:s.college_id,limit:1}),cache:'no-store'});
        const result=await check.json();if(!check.ok)throw new Error(result.error||'Quality check not completed');
        const row=result.results?.[0];
        setBatchResults(prev=>({...prev,[s.college_id]:row?.status==='ok'?'Imported':row?'Needs individual review: '+(row.error||row.reason||'Quality gate'):'Approved; queued'}));
        if(row?.status==='ok')setCompletedRecoveryIds(prev=>new Set(prev).add(s.college_id));
      }catch(e){setBatchResults(prev=>({...prev,[s.college_id]:(saved?'Approval saved; check queued: ':'Not approved: ')+(e instanceof Error?e.message:'Unknown error')}));}
    }
    await load();setBatchBusy(false);
  }
  const nextReadySchool=readyRecoverySchools.find(s=>s.college_id!==verifySchool?.college_id&&!skippedRecoveryIds.has(s.college_id));
  function reviewNextReadySchool(skipCurrent=false){
    if(verifySaving||manualSaving||hostApproving||sourceChecking)return;
    if(skipCurrent&&verifySchool)setSkippedRecoveryIds(previous=>new Set(previous).add(verifySchool.college_id));
    if(nextReadySchool)openVerify(nextReadySchool);else setVerifySchool(null);
  }
  const examinedRecoverySchools=attentionRecoverySchools.filter(s=>sourcePreviews[s.college_id]?.checked_at);
  const inactiveBlockedSchools=(cleanup?.exceptions||[]).filter(x=>
    x.status==='blocked'&&['inactive_program','future_program'].includes(x.reason));
  const otherBlockedSchools=(cleanup?.exceptions||[]).filter(x=>
    x.status==='blocked'&&x.reason!=='blocked'&&!['inactive_program','future_program'].includes(x.reason));
  const liveVerifySchool=cleanup?.exceptions.find(x=>x.college_id===verifySchool?.college_id)||verifySchool;
  const liveAccessBlocked=Boolean(liveVerifySchool?.status==='blocked'&&liveVerifySchool.reason==='blocked');
  const timeoutCount=(cleanup?.exceptions||[]).filter(x=>x.status==='review'&&x.reason==='timeout').length;
  const retryEligibleCount=(cleanup?.exceptions||[]).filter(x=>x.status==='review'
    &&!['inactive_program','staff_conflict','source_access','manual_verification'].includes(x.reason)
    &&(group==='all'||x.reason===group)).length;
  const qualityCount=(cleanup?.exceptions||[]).filter(x=>x.status==='review'&&x.reason==='quality').length;
  const pendingCount=cleanup?.summary.pending||0;
  const importedPercent=d?.total?Math.round(d.imported/d.total*100):0;
  return <AppShell><main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 md:px-8">
    <PageHeader eyebrow="PLATFORM ADMIN" title="College Staff Intelligence"
      subtitle="Official-source ingestion, coaching staff coverage and cleanup across college softball."/>
    <div className="mt-3"><a className="text-sm font-semibold text-red-700 underline hover:text-red-900" href="/platform-admin/coach-directory/missing-emails">Manage coaches missing emails</a><a className="ml-4 text-sm font-semibold text-red-700 underline hover:text-red-900" href="/platform-admin/coach-directory/schools-missing-coaches">Manage schools missing coaches</a></div>
    <div className="mt-6 flex flex-wrap items-center gap-3">
      <label htmlFor="division" className="text-xs font-black uppercase text-slate-500">Division</label>
      <select id="division" className="input w-full max-w-52" value={division} disabled={running||busy||diagnosing||verifySaving||sourceBatch||sourceChecking||batchBusy}
        onChange={e=>{diagnoseStop.current=true;setDiagnostics([]);setDiagnosticTotal(0);setDiagnosticError('');currentDivision.current=e.target.value;setDivision(e.target.value);setDivisionRun(null);setPreviewDivision('');setSourceError('');setVerifySchool(null);setD(null);setCleanup(null);setExpanded(false);setFilter('auto');setRecoveryFilter('all');setFailureFilter('all');setBatchOpen(false);setBatchSelected(new Set());setBatchResults({});setGroup('all');setMessage('');setError('');}}>
        {opts.map(([v,l])=><option value={v} key={v}>{l}</option>)}
      </select>
      {division!=='all'&&<a href="#college-staff-cleanup" className="btn btn-red ml-auto">
        {reviewCount===0&&blockedCount>0?'Review '+(opts.find(x=>x[0]===division)?.[1]||division)+' blocked schools'
          :'Continue '+(opts.find(x=>x[0]===division)?.[1]||division)+' cleanup'}
        <ArrowRight size={15}/></a>}
      <button type="button" className="btn" onClick={()=>void load()} aria-label="Refresh status"><RefreshCw size={16}/>Refresh</button>
    </div>
    {!d?<div className="card mt-4 p-6">Loading…</div>:<>
      <section className="card mt-4 p-5 sm:p-6">
        <div className="flex justify-between gap-4"><div>
          <div className="rr-eyebrow">PIPELINE · {opts.find(x=>x[0]===division)?.[1]}</div>
          <div className="mt-1 text-3xl font-black">{d.imported} / {d.total}</div>
          <div className="muted text-sm">{importedPercent}% imported · {d.coaches} active coaches</div>
          <div className="mt-1 text-xs text-slate-500">{d.complete} of {d.total} programs assessed · {d.review} review · {d.blocked} blocked</div>
        </div><div className={'font-black uppercase '+(d.state==='stalled'?'text-red-600':d.state==='complete'?'text-green-700':'text-slate-900')}>{d.state}</div></div>
        <div className="mt-5 h-3 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full bg-slate-950" style={{width:importedPercent+'%'}}/>
        </div>
      </section>
      {(division==='JC'||division==='NCAA D3')&&<section className="mt-4 rounded-xl border border-slate-200 bg-white p-5" aria-label="Full division import">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-black">Full division import</h2>
            <p className="mt-1 text-sm text-slate-600">
              {divisionRun?.status==='running'?'Running automatically in scheduled batches, including when this page is closed.':
               divisionRun?.status==='completed'?'All queued schools have been assessed. Review exceptions below.':
               'Queue every remaining eligible school and process automatically in the background.'}
            </p>
            <p className="mt-1 text-xs text-slate-500">{d.complete} assessed · {d.pending} pending · {d.processing} processing · {d.review} review · {d.blocked} blocked</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {divisionRun?.status==='running'
              ?<button type="button" className="btn" disabled={divisionActionBusy} onClick={()=>void divisionAction('pause')}><Square size={15}/>Pause</button>
              :<button type="button" className="btn btn-red" disabled={divisionActionBusy}
                onClick={()=>void divisionAction(divisionRun?.status==='paused'?'resume':'start')}>
                <Play size={15}/>{divisionRun?.status==='paused'&&d.pending>0?'Resume full division':'Start all remaining schools'}
              </button>}
          </div>
        </div>
        {divisionRun?.last_error&&<p className="mt-3 text-sm text-red-700" role="alert">Last worker error: {divisionRun.last_error}</p>}
        <p className="mt-3 text-xs text-slate-500">The scheduler processes a bounded number of schools per run. Temporary timeouts may be retried once; access blocks and quality issues stay in review. Progress is saved across visits.</p>
      </section>}
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        {['imported','review','blocked','processing','pending'].map(k=><div className="card p-4" key={k}>
          <div className="text-2xl font-black">{d[k]}</div><div className="text-xs font-bold uppercase text-slate-500">{k}</div>
        </div>)}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[['Email',d.email],['Phone',d.phone],['Coach X',d.twitter]].map(([label,n]:any)=><div className="card p-4" key={label}>
          <div className="text-2xl font-black">{n} <span className="text-sm text-slate-400">/ {d.coaches}</span></div>
          <div className="text-xs font-bold uppercase text-slate-500">{label} coverage · {d.coaches?Math.round(n/d.coaches*100):0}%</div>
        </div>)}
      </div>
      <p className="mt-2 text-xs text-slate-500">X coverage counts profiles stored on coach records. Shared athletics and unrelated sports accounts are excluded when identified; remaining profiles may still need verification.</p>
      {division==='all'&&<div className="card mt-4 overflow-x-auto"><table className="w-full min-w-[700px] text-sm">
        <thead><tr className="border-b text-left"><th className="p-3">Division</th><th>Programs</th><th>Processed</th><th>Coaches</th><th>Email</th><th>Phone</th><th>X</th><th>State</th></tr></thead>
        <tbody>{d.divisions?.map((x:any)=><tr className="border-b" key={x.division}>
          <td className="p-3 font-bold">{opts.find(o=>o[0]===x.division)?.[1]}</td><td>{x.total}</td>
          <td>{x.complete} ({x.percent}%)</td><td>{x.coaches}</td>
          <td>{x.coaches?Math.round(x.email/x.coaches*100):0}%</td>
          <td>{x.coaches?Math.round(x.phone/x.coaches*100):0}%</td>
          <td>{x.coaches?Math.round(x.twitter/x.coaches*100):0}%</td>
          <td className="font-bold uppercase">{x.state}</td></tr>)}</tbody>
      </table></div>}
      <p className="mt-4 text-xs text-slate-500">Last ingestion activity: {date(d.lastActivity)} · Refreshes every 15 seconds</p>
    </>}

    
    {recoveryReview.length>0&&<aside className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4" aria-label="Open coach source reviews">
      <div>
        <p className="font-black text-amber-950">{recoveryReview.length} coach source review case{recoveryReview.length===1?'':'s'} still open · all divisions</p>
        <p className="mt-1 text-sm text-amber-900">
          {recoveryReview.map(x=>x.coach+' ('+x.school+')').join(' · ')}.
          These identity and source conflicts are separate from the school import queue and must not be automatically overwritten or dismissed.
        </p>
      </div>
      <a className="btn" href="#contact-source-reviews">Review open cases <ArrowRight size={15}/></a>
    </aside>}
    {(!backfill?.run || backfill.run.status!=='completed' || backfillRunning || Boolean(backfillError))&&<>
    <section className="card mt-6 p-5 sm:p-6" aria-label="Coach contact backfill">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="rr-eyebrow">CONTACT DATA COMPLETENESS · ALL DIVISIONS</div>
          <h2 className="mt-1 text-xl font-black">Backfill missing coach contacts</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">
            One-time audit of individual official coach bios, including Sidearm pages, across already-imported schools.
            Only missing email and phone fields are filled from verified sources. Profiles checked with the corrected parser are skipped; older Sidearm checks receive one targeted recheck.
          </p>
        </div>
        {backfill?.run&&<span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold uppercase text-slate-700">{backfill.run.status==='running'&&!backfillRunning?'Ready to continue':backfill.run.status==='running'?'Processing':backfill.run.status}</span>}
      </div>
      {backfill&&<div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-slate-50 p-3"><div className="text-xl font-black">{backfill.run?.queued_count??backfill.preview.eligible}</div>
          <div className="text-xs text-slate-500">{backfill.run?'Originally queued':'Eligible unreviewed profiles'}</div></div>
        <div className="rounded-xl bg-slate-50 p-3"><div className="text-xl font-black">{backfill.progress?backfill.progress.total-backfill.progress.pending-backfill.progress.processing:0}</div>
          <div className="text-xs text-slate-500">Checked</div></div>
        <div className="rounded-xl bg-slate-50 p-3"><div className="text-xl font-black">{backfill.progress?.added_emails||0}</div>
          <div className="text-xs text-slate-500">New verified emails</div></div>
        <div className="rounded-xl bg-slate-50 p-3"><div className="text-xl font-black">{backfill.progress?.added_phones||0}</div>
          <div className="text-xs text-slate-500">New verified phones</div></div>
      </div>}
      {backfill?.run&&backfill.progress&&<div className="mt-4">
        <div className="mb-2 flex justify-between text-xs font-semibold text-slate-600">
          <span>{backfill.progress.total-backfill.progress.pending-backfill.progress.processing} / {backfill.progress.total} checked</span>
          <span>{backfill.progress.total?Math.round((backfill.progress.total-backfill.progress.pending-backfill.progress.processing)/backfill.progress.total*100):100}%</span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full bg-slate-950 transition-all" style={{width:(backfill.progress.total?Math.round((backfill.progress.total-backfill.progress.pending-backfill.progress.processing)/backfill.progress.total*100):100)+'%'}}/>
        </div>
        <p className="mt-2 text-xs text-slate-600">
          {backfill.progress.enriched} improved · {backfill.progress.no_email} checked with no new contact · {backfill.progress.error+backfill.progress.blocked} need review · {backfill.progress.pending} waiting
        </p>
      </div>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {!backfill?.run&&<button type="button" className="btn btn-red"
          disabled={!backfill||!backfill.preview.eligible||backfillRunning||running||busy||diagnosing||verifySaving||enriching}
          onClick={()=>void runContactBackfill('start')}><Play size={16}/>Start one-time backfill</button>}
        {backfill?.run?.status==='paused'&&<button type="button" className="btn btn-red"
          disabled={backfillRunning||running||busy||diagnosing||verifySaving||enriching}
          onClick={()=>void runContactBackfill('resume')}><Play size={16}/>Resume backfill</button>}
        {backfill?.run?.status==='running'&&!backfillRunning&&<button type="button" className="btn btn-red"
          disabled={running||busy||diagnosing||verifySaving||enriching}
          onClick={()=>void runContactBackfill('continue')}><Play size={16}/>Continue backfill</button>}
        {backfillRunning&&<button type="button" className="btn" onClick={()=>void pauseContactBackfill()}>
          <Square size={16}/>Pause after current batch</button>}
        {backfill?.run?.status==='completed'&&<span className="flex items-center gap-2 text-sm font-bold text-green-700"><CheckCircle2 size={17}/>One-time backfill complete</span>}
        <button type="button" className="btn" onClick={()=>void loadBackfill().catch(e=>setBackfillError(String(e)))}>
          <RefreshCw size={16}/>Refresh progress
        </button>
      </div>
      <p className="mt-3 text-xs text-slate-500">Click Continue Backfill once to process small batches automatically while this page stays open. You can pause, leave, and resume later without losing progress. No new paid background service is required.</p>
      {backfillError&&<p className="mt-3 text-sm text-red-700" role="alert"><AlertCircle size={15} className="mr-2 inline"/>{backfillError}</p>}
    </section>

    </>}

    {(recoveryRunning || Boolean(recoveryError) || !recovery || recovery.pending>0 || recovery.processing>0 || recoveryReview.length>0)&&<>
    <section className="card mt-6 p-5 sm:p-6" aria-label="Contact exception recovery">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="rr-eyebrow">TARGETED CONTACT RECOVERY · ALL DIVISIONS</div>
          <h2 className="mt-1 text-xl font-black">Recover contact exceptions</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">
            Rechecks only the 26 transient website failures and five valid athletics-host false positives.
            Two source conflicts are held for review, including a broken SJU bio and a Green Bay coach identity discrepancy.
            The completed 960-profile backfill stays unchanged.
          </p>
        </div>
        {recovery&&<span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold uppercase text-slate-700">
          {recoveryRunning?'Retrying':recovery.pending?'Ready to retry':'Retry pass complete'}
        </span>}
      </div>
      {recovery&&<div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-slate-50 p-3"><div className="text-xl font-black">{recoveryFinished} / {recovery.total}</div>
          <div className="text-xs text-slate-500">Classified / processed</div></div>
        <div className="rounded-xl bg-slate-50 p-3"><div className="text-xl font-black">{recovery.enriched}</div>
          <div className="text-xs text-slate-500">Profiles improved</div></div>
        <div className="rounded-xl bg-slate-50 p-3"><div className="text-xl font-black">{recovery.added_emails} / {recovery.added_phones}</div>
          <div className="text-xs text-slate-500">New emails / phones</div></div>
        <div className="rounded-xl bg-slate-50 p-3"><div className="text-xl font-black">{recovery.needs_review+recovery.error+recovery.blocked}</div>
          <div className="text-xs text-slate-500">Unresolved cases</div></div>
      </div>}
      {recovery&&<div className="mt-4">
        <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-600">
          <span>{recovery.retry_total-recovery.pending-recovery.processing} of {recovery.retry_total} targeted retries finished</span>
          <span>{recovery.pending} waiting</span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full bg-slate-950 transition-all"
            style={{width:(recovery.retry_total?Math.round((recovery.retry_total-recovery.pending-recovery.processing)/recovery.retry_total*100):100)+'%'}}/>
        </div>
        <p className="mt-2 text-xs text-slate-600">
          {recovery.checked} rechecked with no new contacts · {recovery.error+recovery.blocked} retry failures · {recovery.needs_review} source review
        </p>
      </div>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {recovery&&recovery.pending>0&&!recoveryRunning&&<button type="button" className="btn btn-red"
          disabled={backfillRunning||running||busy||diagnosing||verifySaving||enriching}
          onClick={()=>void runContactRecovery()}><Play size={16}/>Recover {recovery.pending} remaining profiles</button>}
        {recoveryRunning&&<button type="button" className="btn"
          onClick={()=>{recoveryStop.current=true;}}><Square size={16}/>Stop after current batch</button>}
        {recovery&&recovery.pending===0&&recovery.processing===0&&<span className="flex items-center gap-2 text-sm font-bold text-green-700">
          <CheckCircle2 size={17}/>One-time retry pass finished</span>}
        <button type="button" className="btn" onClick={()=>void loadRecovery().catch(e=>setRecoveryError(String(e)))}>
          <RefreshCw size={16}/>Refresh results
        </button>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Runs two profiles per request while this page stays open. Each failed profile gets at most one targeted retry.
        Original coach contacts, source verification states, and backfill history are preserved.
      </p>
      {recoveryError&&<p className="mt-3 text-sm text-red-700" role="alert"><AlertCircle size={15} className="mr-2 inline"/>{recoveryError}</p>}
      {recoveryReview.length>0&&<div id="contact-source-reviews" className="mt-5 scroll-mt-6 border-t pt-4">
        <h3 className="text-sm font-black">Cases still requiring source review ({recoveryReview.length})</h3>
        <p className="mt-1 text-xs text-amber-800">Open until a Super Owner verifies the current official coaching staff. A broken biography or a player roster is not sufficient evidence to replace a coach.</p>
        <div className="mt-3 space-y-3">
          {recoveryReview.map(item=><div key={item.coach_id} className="rounded-xl border border-slate-200 p-3 text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <div className="font-bold">{item.coach} <span className="font-normal text-slate-600">· {item.school}</span></div>
              <span className="text-xs font-semibold uppercase text-slate-500">{item.issue.replaceAll('_',' ')} · {item.status.replaceAll('_',' ')}</span>
            </div>
            <p className="mt-1 text-xs text-slate-600">{item.review_note||item.error||'Official source needs another review.'}</p>
            <div className="mt-2 flex flex-wrap gap-4 text-xs">
              {item.official_bio_url&&<a className="font-semibold text-blue-700 underline" href={item.official_bio_url}
                target="_blank" rel="noopener noreferrer">Original coach bio <ExternalLink size={12} className="inline"/></a>}
              {item.source_candidate_url&&<a className="font-semibold text-blue-700 underline" href={item.source_candidate_url}
                target="_blank" rel="noopener noreferrer">Official replacement candidate <ExternalLink size={12} className="inline"/></a>}
              <a className="font-semibold text-blue-700 underline"
                href={'https://www.google.com/search?q='+encodeURIComponent(item.school+' softball coaches official current staff')}
                target="_blank" rel="noopener noreferrer">Find current coaching staff <ExternalLink size={12} className="inline"/></a>
            </div>
            <button type="button" className="mt-3 text-xs font-bold text-slate-800 underline"
              onClick={()=>setOpenRecoveryCase(v=>v===item.coach_id?null:item.coach_id)}>
              {openRecoveryCase===item.coach_id?'Hide review checklist':'Show source review checklist'}
            </button>
            {openRecoveryCase===item.coach_id&&<div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              <p className="font-black">Before changing this coach record:</p>
              <ol className="mt-2 list-decimal space-y-1 pl-4">
                <li>Open the current official softball coaching staff directory for {item.school}.</li>
                <li>Confirm whether {item.coach} is explicitly listed as a current coach, including the role.</li>
                <li>Check any replacement candidate against that same official staff directory, not an athlete roster or broken biography.</li>
                <li>Keep this case open until the verified identity and contact correction can be safely applied. No automatic replacements.</li>
              </ol>
            </div>}
          </div>)}
        </div>
      </div>}
    </section>

    </>}

    {division!=='all'&&<section id="college-staff-cleanup" className="card mt-6 scroll-mt-6 overflow-hidden">
      <div className="border-b p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><div className="rr-eyebrow">CLEANUP WORKBENCH</div>
            <h2 className="mt-1 text-xl font-black">{reviewCount===0&&blockedCount>0?'Blocked Schools Review':(opts.find(x=>x[0]===division)?.[1]||division)+' exception recovery'}</h2>
            <p className="mt-1 text-sm text-slate-500">{reviewCount===0&&blockedCount>0
              ?'The review queue is clear. Recover active programs whose official sites block automated access by manually verifying their coaching staff. Inactive programs remain on hold.'
              :'Retry review schools by failure pattern, then process the queue without repeating manual approvals. Access-blocked schools use the separate manual verification fallback.'}</p>
          </div>
          <span className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-bold">{reviewCount} review · {cleanup?.summary.blocked||0} blocked</span>
        </div>
        <div className="mt-5 flex flex-wrap items-end gap-3">
          {reviewCount>0&&<div className="min-w-[190px] flex-1 sm:max-w-72">
            <label htmlFor="failure-group" className="mb-1 block text-xs font-bold text-slate-600">Issue group · filter & retry</label>
            <select id="failure-group" className="input w-full" value={group} onChange={e=>{setGroup(e.target.value);setRecoveryFilter('all');setFailureFilter('all');setExpanded(false);}} disabled={running||busy||diagnosing||verifySaving}>
              {groups.map(([value,label])=><option key={value} value={value}>{label}</option>)}
            </select>
          </div>}
          {reviewCount>0&&retryEligibleCount>0&&<button type="button" className="btn btn-red" disabled={running||busy||diagnosing||verifySaving} onClick={()=>void requeue()}>
            <Play size={16}/>{busy?'Queuing…':group==='all'?'Retry & process reviews':'Retry up to '+Math.min(10,retryEligibleCount)+' '+(groups.find(x=>x[0]===group)?.[1]||'reviews').toLowerCase()}
          </button>}
          {reviewCount>0&&retryEligibleCount===0&&<span className="self-center text-xs font-semibold text-amber-800">Manual review only · no automatic retries</span>}
          {(pendingCount>0||reviewCount>0)&&<button type="button" className="btn" disabled={running||busy||diagnosing||verifySaving||!pendingCount} onClick={()=>void runQueue()}>
            <Play size={16}/>Process {pendingCount} queued
          </button>}
          <button type="button" className="btn" disabled={running||busy||diagnosing||verifySaving||enriching} onClick={()=>void enrichCoachContacts()}>
            <RefreshCw size={16}/>{enriching?'Checking coach bios…':'Enrich coach contacts'}
          </button>
          {running&&<button type="button" className="btn" onClick={()=>{stop.current=true;setMessage('Stopping after the current school…')}}>
            <Square size={15}/>Stop after current
          </button>}
        </div>
        {reviewCount===0&&blockedCount>0&&<p className="mt-3 text-sm font-semibold text-green-800">
          <CheckCircle2 size={16} className="mr-1 inline"/>No review schools to retry. Use manual official-source review for the access-blocked programs below.
        </p>}
        {timeoutCount>0&&<div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-sm font-semibold text-slate-800">{timeoutCount} timeout school{timeoutCount===1?'':'s'} still need review. Inspect their official pages before retrying.</p>
          <button type="button" className="btn" onClick={()=>{
            setGroup('timeout');setFilter('review');setExpanded(true);
            document.getElementById('college-staff-attention')?.scrollIntoView({behavior:'smooth',block:'start'});
          }}>
            View {timeoutCount} timeout schools <ArrowRight size={15}/>
          </button>
        </div>}
        {qualityCount>0&&<div className="mt-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn" disabled={running||busy||diagnosing} onClick={()=>void diagnoseQuality()}>
              <RefreshCw size={15}/>{diagnosing?'Inspecting official pages…':'Inspect '+qualityCount+' quality gate cases'}
            </button>
            <span className="text-xs text-slate-500">Read-only: checks official pages without importing, changing, or requeuing coach records.</span>
            {diagnosing&&<button type="button" className="btn" onClick={()=>{diagnoseStop.current=true;}}>Stop inspection</button>}
          </div>
          {(diagnosing||diagnostics.length>0)&&<p className="mt-2 text-xs font-semibold text-slate-600" role="status">
            {diagnosing?'Inspecting':'Inspected'} {diagnostics.length} of {diagnosticTotal||qualityCount} schools.
            {diagnostics.length>0&&' '+activeQuality.length+' still in quality-gate review · '+hiddenQuality+' no longer in quality-gate review.'}
          </p>}
          {diagnostics.length>0&&readyQuality.length>0&&<div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-green-200 bg-green-50 px-3 py-3">
            <div className="flex-1 text-sm text-green-950">
              <strong>{readyQuality.length} school{readyQuality.length===1?'':'s'} ready for your official-source review.</strong>
              <span className="ml-1">The preview found coaching candidates, but nothing is approved or imported until you confirm the source.</span>
            </div>
            <button type="button" className="btn btn-red" disabled={running||busy||diagnosing||verifySaving}
              onClick={()=>reviewQualitySource(readyQuality[0])}>
              Review first source <ArrowRight size={15}/>
            </button>
          </div>}
          {diagnosticError&&<p className="mt-2 text-sm text-red-700" role="alert">{diagnosticError}</p>}
        </div>}
        {running&&<div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm font-semibold" role="status">
          <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-red-600"/> Running cleanup: {runStats.processed} processed, {runStats.imported} imported, {runStats.review} review, {runStats.blocked} blocked.
        </div>}
        {message&&!running&&<div className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-sm" role="status"><CheckCircle2 size={16} className="mt-0.5 shrink-0"/>{message}</div>}
        {error&&<div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert"><AlertCircle size={16} className="mt-0.5 shrink-0"/>{error}</div>}
      </div>

      {attentionRecoverySchools.length>0&&<div className="border-b border-blue-200 bg-blue-50 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h3 className="font-black text-slate-950">Recover coaching staff</h3>
            <div className="mt-2 flex flex-wrap gap-2">{recoveryFilters.filter(([k])=>k!=='unchecked').map(([key,label])=><button type="button" key={key} className={'rounded-md border px-2 py-1 text-xs font-semibold '+(recoveryFilter===key?'border-blue-700 bg-blue-100':'border-blue-200 bg-white hover:border-blue-500')} onClick={()=>filterRecovery(key)}>{attentionRecoverySchools.filter(s=>matchesRecovery(s,key)).length} {label.toLowerCase()}</button>)}</div>
            <p className="mt-1 text-xs text-slate-600">Scans review and access-blocked schools in this division. Drafts are saved; no coach records change until approved.</p></div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-red" disabled={sourceBatch||sourceChecking||running||busy||diagnosing||verifySaving||previewDivision!==division}
              onClick={()=>void scanAttentionSources()}>{sourceBatch?'Scanning…':examinedRecoverySchools.length===attentionRecoverySchools.length?'Rescan unresolved':'Scan schools requiring attention'}</button>
            {sourceBatch&&<button type="button" className="btn" onClick={()=>{sourceStop.current=true;}}>Pause scan</button>}
            <button type="button" className="btn" disabled={!readyRecoverySchools.length||running||busy||diagnosing||verifySaving||manualSaving||hostApproving}
              onClick={()=>{setSkippedRecoveryIds(new Set());openVerify(readyRecoverySchools[0]);}}>Review next ready school <ArrowRight size={15}/></button>
            <button type="button" className="btn" disabled={!batchEligible.length||batchBusy||sourceBatch||running||busy} onClick={()=>{setBatchOpen(true);setBatchSelected(new Set());setBatchResults({});}}>Review &amp; approve multiple ({batchEligible.length})</button>
          </div>
        </div>
        {sourceBatch&&sourceProgress.division===division&&sourceProgress.total>0&&<p className="mt-3 text-sm font-semibold" role="status">Scanning: {sourceProgress.done} / {sourceProgress.total} checked · {sourceProgress.ready} with coach drafts</p>}
        {sourceError&&<p role="alert" className="mt-2 text-sm text-red-700">{sourceError}</p>}
      </div>}
      {batchOpen&&<div className="border-b bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-black">Review prepared schools</h3><button type="button" className="btn" disabled={batchBusy} onClick={()=>setBatchOpen(false)}>Close</button></div>
        <p className="mt-1 text-sm text-slate-600">Open each official listing, check the displayed staff and contacts, then select the schools you have verified. Changed sources or staff return to review. Existing staff, partial directories, access blocks and prior approvals need individual review.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2"><button type="button" className="btn btn-red" disabled={batchBusy||!batchSelected.size||busy||running||sourceBatch} onClick={()=>void approveBatch()}>{batchBusy?'Checking selected schools…':'Approve selected ('+batchSelected.size+')'}</button><span className="text-xs text-slate-600">{batchEligible.length} eligible · {readyRecoverySchools.length-batchEligible.length} individual review</span></div>
        <div className="mt-3 max-h-[520px] overflow-y-auto divide-y border-y">{batchEligible.map(s=>{const c=sourcePreviews[s.college_id].candidates[0];return <div key={s.college_id} className="py-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-bold">{s.name}</span><a className="text-xs font-semibold text-blue-700 underline" href={c.source_url} target="_blank" rel="noopener noreferrer">Official coaching listing <ExternalLink size={12} className="inline"/></a></div>
          {c.coaches.map((coach,i)=><div key={i} className="mt-1 text-xs text-slate-700">{coach.name} · {coach.title}{coach.email?' · '+coach.email:''}{coach.phone?' · '+coach.phone:''}</div>)}
          <label className="mt-2 flex items-center gap-2 text-xs"><input type="checkbox" disabled={batchBusy} checked={batchSelected.has(s.college_id)} onChange={e=>setBatchSelected(prev=>{const n=new Set(prev);if(e.target.checked)n.add(s.college_id);else n.delete(s.college_id);return n;})}/> I checked this official staff listing and the displayed records.</label>
        </div>})}</div>
        {Object.entries(batchResults).map(([id,result])=><p key={id} className="mt-1 text-xs" role="status">{cleanup?.exceptions.find(s=>s.college_id===id)?.name||id}: {result}</p>)}
      </div>}
      {(inactiveBlockedSchools.length>0||otherBlockedSchools.length>0)&&<div className="border-b p-5 sm:p-6">
        <h3 className="font-black text-slate-950">Program status holds · {inactiveBlockedSchools.length+otherBlockedSchools.length}</h3>
        <p className="mt-1 text-sm text-slate-600">These schools are not eligible for the access-blocked manual import shortcut. Confirm active NCAA softball participation independently before reconsidering any program-status hold.</p>
        <div className="mt-3 space-y-2">{[...inactiveBlockedSchools,...otherBlockedSchools].map(s=>
          <div key={s.college_id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
            <span className="font-bold">{s.name}</span>
            <span className="ml-2 text-xs font-bold text-amber-800">ON HOLD · {errorLabel(s.reason)}</span>
            <p className="mt-1 text-xs text-slate-600">{s.last_error}</p>
          </div>)}</div>
      </div>}
      {hostCases.length>0&&<div className="border-b border-blue-200 bg-blue-50 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-black text-slate-950">{hostCases.length} official coaching source{hostCases.length===1?'':'s'} ready for staff validation</h3>
            <p className="mt-1 text-sm text-slate-700">Your saved coaching pages are ready for direct softball staff validation. RLTNL will use each exact URL, verify coach names and roles, and flag any contacts or identities that cannot be confirmed.</p>
          </div>
          <button type="button" className="btn btn-red" disabled={hostChecking||hostApproving||verifySaving}
            onClick={()=>openVerify(hostCases[0])}>Validate first saved coaching page <ArrowRight size={15}/></button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">{hostCases.map(s=>
          <button key={s.college_id} type="button" disabled={hostChecking||hostApproving||verifySaving}
            onClick={()=>openVerify(s)}
            className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 hover:border-red-400">
            {s.name} · {s.verification?.source_url?.split('/')[2]||'Unrecognized athletics host'}
          </button>)}</div>
      </div>}
      {manualCases.length>0&&<div className="border-b border-amber-200 bg-amber-50 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-black text-amber-950">{manualCases.length} official source{manualCases.length===1?'':'s'} verified · staff import still needs review</h3>
            <p className="mt-1 text-sm text-amber-900">Your official source is saved, but automated extraction could not safely finish (including access-blocked sites). Verify each coach on the official page and import only after identity, role and contact checks pass.</p>
          </div>
          <button type="button" className="btn btn-red" onClick={()=>openVerify(manualCases[0])} disabled={manualSaving||verifySaving}>
            Review saved staff <ArrowRight size={15}/>
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">{manualCases.map(s=>
          <button key={s.college_id} type="button" onClick={()=>openVerify(s)}
            disabled={manualSaving||verifySaving}
            className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-bold text-amber-950 hover:border-red-500">
            {s.name} · {s.verification?.recheck_message||'Parser review required'}
          </button>)}</div>
      </div>}
      {diagnostics.length>0&&activeQuality.length===0&&!diagnosing&&<div className="border-b p-5 sm:p-6">
        <div className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-950" role="status">
          <CheckCircle2 size={19} className="mt-0.5 shrink-0"/>
          <div><strong>No inspected quality-gate cases remain in review.</strong>
            <p className="mt-1">{hiddenQuality} historical inspection result{hiddenQuality===1?' is':'s are'} hidden.
              Imported and blocked outcomes remain in the pipeline totals above; other unresolved issues are in Schools requiring attention below.</p>
          </div>
        </div>
      </div>}
      {activeQuality.length>0&&<div className="border-b p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="font-black">Quality gate inspection report · {activeQuality.length} open</h3>
            <p className="mt-1 text-xs text-slate-500">Only current quality-gate reviews are shown. Imported, blocked, or reclassified schools disappear automatically after status refresh. Parser previews are not imported coaches.</p>
          </div>
          <button type="button" className="btn" onClick={()=>void navigator.clipboard.writeText(
            activeQuality.map(x=>[x.name,x.status,x.issue,x.source_url||'',x.coaches.map(c=>c.name+' ('+c.title+')').join('; ')].join(' | ')).join('\n')
          )}>Copy open cases</button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-700">
          <span className="rounded-lg bg-green-50 px-3 py-2 text-green-800">{readyQuality.length} ready for source verification</span>
          {manualQuality.length>0&&<span className="rounded-lg bg-blue-50 px-3 py-2 text-blue-900">{manualQuality.length} verified source · manual import</span>}
          <span className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">{investigatedQuality} need investigation</span>
          <span className="text-slate-500">Reviewable schools first. No coach is imported by inspection.</span>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
          {orderedQuality.map(x=>{
            const school=cleanup?.exceptions.find(s=>s.college_id===x.college_id&&s.status==='review');
            const ready=readyQuality.some(s=>s.college_id===x.college_id);
            const savedManual=school?.verification?.outcome==='verified'&&school?.verification?.recheck_status==='needs_review';
            const liveSource=school?.verification?.source_url||school?.staff_navigation_url||school?.staff_url||x.source_url;
            return <article key={x.college_id} className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h4 className="font-black text-slate-950">{x.name}</h4>
                <span className={'rounded-md px-2 py-1 text-[11px] font-bold '+(ready?'bg-green-50 text-green-800':'bg-amber-50 text-amber-900')}>
                  {savedManual?'Source verified · staff import needed':ready?'Ready to verify':'Needs investigation'}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-600">{savedManual
                ?school?.verification?.recheck_message||'Automated staff import stopped for review'
                :x.issue+' · '+x.head_count+' head coach candidate'+(x.head_count===1?'':'s')}</p>
              {x.coaches.length>0?<div className="mt-3 space-y-1.5 text-sm text-slate-800">
                {x.coaches.map((c,i)=><div key={i}><span className="font-semibold">{c.name}</span> <span className="text-slate-500">· {c.title}</span></div>)}
              </div>:<p className="mt-3 text-sm text-slate-500">No coach candidates. Find a current official coaching page and enter its URL in verification.</p>}
              <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-4 text-xs">
                {liveSource?.startsWith('https://')&&
                  <a href={liveSource} target="_blank" rel="noopener noreferrer" className="font-bold text-blue-700 underline">
                    Open official page <ExternalLink size={12} className="inline"/>
                  </a>}
                <a href={'https://www.google.com/search?q='+encodeURIComponent(x.name+' softball coaches official athletics')}
                  target="_blank" rel="noopener noreferrer" className="font-bold text-blue-700 underline">
                  Find current staff <ExternalLink size={12} className="inline"/>
                </a>
              </div>
              {school&&<button type="button" className={'btn mt-3 w-full justify-center '+(ready?'btn-red':'')}
                disabled={running||busy||diagnosing||verifySaving}
                onClick={()=>reviewQualitySource(x)}>
                <ShieldCheck size={15}/>{savedManual?'Review saved coaches & import':ready?'Review & verify source':'Update / verify official source'} <ArrowRight size={14}/>
              </button>}
            </article>;
          })}
        </div>
      </div>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
        <div id="college-staff-attention">
          {exclusionError&&<p role="alert" className="mb-3 text-sm font-semibold text-red-700">{exclusionError}</p>}
          <details className="mb-3 rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer text-sm font-bold">Inactive / excluded schools ({excludedSchools.length})</summary>
            <div className="mt-3 space-y-2">{excludedSchools.map(x=><div key={x.college_id} className="flex flex-wrap items-center justify-between gap-3 text-sm"><span>{x.colleges?.name||x.college_id} · {x.reason==='inactive_program'?'Inactive':'Excluded'}</span><button type="button" className="btn" disabled={exclusionSaving===x.college_id} onClick={()=>void changeExclusion(x.college_id,x.colleges?.name||'school','restore')}>Restore school</button></div>)}</div>
          </details><h3 className="font-black">Schools requiring attention</h3>
          <p className="mt-1 text-xs text-slate-500">Open a school to see recovered staff and sources. Approve actual records; manual entry is a fallback.</p>
          <div className="mt-3 flex flex-wrap gap-2"><select className="input w-auto" aria-label="Recovery result" value={recoveryFilter} onChange={e=>filterRecovery(e.target.value)}>{recoveryFilters.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
          {recoveryFilter==='unresolved'&&<select className="input w-auto" aria-label="Failure reason" value={failureFilter} onChange={e=>{setFailureFilter(e.target.value);setExpanded(false)}}><option value="all">All failure reasons</option>{failureFilters.map(([key,label])=><option key={key} value={key}>{label} ({attentionRecoverySchools.filter(s=>matchesRecovery(s,'unresolved')&&recoveryFailure(sourcePreviews[s.college_id])===key).length})</option>)}</select>}
          {['source_found','navigation_found','unresolved'].includes(recoveryFilter)&&<button type="button" className="btn" disabled={!filteredRecovery.length||sourceBatch||sourceChecking||batchBusy||running||busy||diagnosing} onClick={()=>void scanAttentionSources(filteredRecovery)}>Retry these {filteredRecovery.length} schools</button>}
          </div><p className="mt-1 text-xs text-slate-600">{exceptions.length} schools match</p>
          {selectedFilter==='review'&&group!=='all'&&<p className="mt-1 text-xs font-semibold text-blue-800">
            Showing {exceptions.length} {groups.find(x=>x[0]===group)?.[1]?.toLowerCase()} cases from {reviewCount} review schools.
            <button type="button" className="ml-2 underline" onClick={()=>{setGroup('all');setExpanded(false);}}>Show all review issues</button>
          </p>}
        </div>
        <select aria-label="Filter exception status" className="input w-44" value={selectedFilter} onChange={e=>{setFilter(e.target.value);setRecoveryFilter('all');setFailureFilter('all');setExpanded(false)}}>
          <option value="review">Review</option><option value="blocked">Blocked</option>
          <option value="pending">Pending</option><option value="processing">Processing</option><option value="all">All exceptions</option>
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-5 py-3">School</th><th className="px-3 py-3">Issue</th>
              <th className="px-3 py-3">Attempts</th><th className="px-3 py-3">Updated</th><th className="px-5 py-3">Source</th></tr>
          </thead>
          <tbody className="divide-y">{shown.map(x=><tr key={x.college_id} className="hover:bg-slate-50/80">
            <td className="px-5 py-3">
              <div className="font-bold">{x.name}</div>{typeof x.active_coach_count==='number'&&<div className="mt-1 text-xs text-slate-600">{x.active_coach_count===0?'No active coaches':x.active_coach_count+' active coach records'}</div>}
              <div className="mt-1 text-xs text-slate-500">{sourcePreviews[x.college_id]?.status==='candidate'?'Staff found · ready to review':sourcePreviews[x.college_id]?.status==='source_found'?'Source located · staff not extracted':sourcePreviews[x.college_id]?.status==='navigation_found'?'Athletics site · staff not located':sourcePreviews[x.college_id]?.checked_at?'Checked · unresolved':x.status}</div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button type="button" disabled={running||busy||diagnosing||verifySaving}
                  onClick={()=>openVerify(x)}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 hover:border-red-300 hover:text-red-700 disabled:opacity-50">
                  <ShieldCheck size={14}/>{x.status==='blocked'&&x.reason==='blocked'?'Review official staff':x.verification?.recheck_status==='host_review'?'Approve athletics host':x.status==='blocked'&&x.reason==='inactive_program'?'Review program status':x.verification?'Edit verification':'Review staff'}
                </button>
                <details className="relative inline-block text-left">
                  <summary className="cursor-pointer list-none rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50">Manage School ▾</summary>
                  <div className="absolute left-0 top-full z-30 mt-1 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-xl"><button type="button" className="block w-full rounded-lg px-3 py-2 text-left text-xs font-bold hover:bg-slate-50" onClick={()=>setAddSchool({id:x.college_id,name:x.name})}>Add Coach Manually</button>
                    <button type="button" disabled={exclusionSaving===x.college_id} className="block w-full rounded-lg px-3 py-2 text-left hover:bg-slate-50" onClick={()=>void changeExclusion(x.college_id,x.name,'inactive_program')}>
                      <span className="block text-xs font-bold">Mark softball inactive</span><span className="block text-[11px] text-slate-500">Program no longer operates; stop staff imports.</span>
                    </button>
                    <button type="button" disabled={exclusionSaving===x.college_id} className="block w-full rounded-lg px-3 py-2 text-left hover:bg-slate-50" onClick={()=>void changeExclusion(x.college_id,x.name,'excluded')}>
                      <span className="block text-xs font-bold">Exclude school</span><span className="block text-[11px] text-slate-500">Remove from new recruiting and staff imports without claiming the program is inactive.</span>
                    </button>
                    <p className="border-t border-slate-100 px-3 pt-2 text-[11px] text-slate-500">Both actions are reversible and preserve recruiting history.</p>
                  </div>
                </details>
                {x.verification&&<span className={'rounded-md px-2 py-1 text-[11px] font-semibold '+
                  (x.verification.recheck_status==='passed'?'bg-green-50 text-green-800':
                    x.verification.outcome==='inactive_program'?'bg-slate-100 text-slate-700':
                    'bg-amber-50 text-amber-800')}>
                  {x.verification.outcome==='inactive_program'?'Reported inactive':
                    x.verification.outcome==='incorrect_source'?'Incorrect source':
                    x.verification.outcome==='unable_to_verify'?'Unable to verify':
                    x.verification.recheck_status==='passed'?'Source checked · imported':
                    x.verification.recheck_status==='pending'?'Source verified · queued':
                    x.verification.recheck_status==='host_review'?'Saved source · validate coaches':
                    'Source verified · needs review'}
                </span>}
              </div>
              {x.verification&&<div className="mt-1 text-[11px] font-normal text-slate-500">
                Last checked by Super Owner · {date(x.verification.verified_at)}
              </div>}
            </td>
            <td className="px-3 py-3"><div className="font-semibold">{errorLabel(x.reason)}</div>
              <div className="mt-1 max-w-64 break-words text-xs text-slate-500">{x.last_error||'—'}</div></td>
            <td className="px-3 py-3 tabular-nums">{x.attempts}</td>
            <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">{date(x.updated_at)}</td>
            <td className="px-5 py-3"><div className="flex flex-col items-start gap-2">
              {(x.verification?.source_url||x.staff_navigation_url||x.staff_url)?.startsWith('https://')?
                <a className="inline-flex items-center gap-1 font-semibold text-slate-700 underline hover:text-red-700"
                  href={x.verification?.source_url||x.staff_navigation_url||x.staff_url||'#'} target="_blank" rel="noopener noreferrer">{x.verification?.recheck_status==='host_review'?'Saved proposed source':'Official source'} <ExternalLink size={13}/></a>:
                <span className="text-xs text-slate-400">Not discovered</span>}
              <a className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 underline hover:text-blue-900"
                href={'https://www.google.com/search?q='+encodeURIComponent(x.name+' softball coaches official athletics')}
                target="_blank" rel="noopener noreferrer">Search Google <ExternalLink size={12}/></a>
            </div></td>
          </tr>)}</tbody>
        </table>
        {!exceptions.length&&<p className="p-6 text-sm text-slate-500">No schools in this status.</p>}
      </div>
      {exceptions.length>25&&<div className="border-t p-4 text-center">
        <button type="button" className="btn" onClick={()=>setExpanded(v=>!v)}>
          {expanded?'Show first 25':'Show all '+exceptions.length} <ChevronDown size={15}/>
        </button>
      </div>}
    </section>}
  </main>    {verifySchool&&<div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
      onMouseDown={e=>{if(e.target===e.currentTarget&&!verifySaving&&!manualSaving&&!hostChecking&&!hostApproving)setVerifySchool(null);}}>
      <section role="dialog" aria-modal="true" aria-labelledby="verify-title"
        className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:max-h-[calc(100dvh-3rem)]">
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div><div className="rr-eyebrow">{verifyResultKind==="success"?"IMPORT COMPLETE":staffStep||compactRecovery?"REVIEW COACHING STAFF":"VERIFY OFFICIAL SOURCE"}</div>
            <h2 id="verify-title" className="mt-1 text-xl font-black text-slate-950">{verifySchool.name}</h2>
            <p className="mt-1 text-xs text-slate-500">{verifyResultKind==='success'?'':staffStep?'Official source saved · approve only the listed staff':compactRecovery?'Check the listed coaches against the official page.':hostApprovalComplete?'Source validation results':'Confirm the official softball source.'}</p>
          </div>
          <button type="button" disabled={verifySaving||manualSaving||hostChecking||hostApproving} aria-label="Close verification"
            onClick={()=>setVerifySchool(null)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-50">
            <X size={20}/></button>
        </div>
        <form onSubmit={e=>{if(hostApprovalComplete||manualMode||(needsHostApproval&&!hostEditing)){e.preventDefault();return;}void saveVerification(e);}} className="flex min-h-0 flex-1 flex-col">
          <div ref={reviewBody} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
          <div className="flex justify-end"><button type="button" className="btn" disabled={verifySaving||manualSaving} onClick={()=>setAddSchool({id:verifySchool.college_id,name:verifySchool.name})}>+ Add Coach Manually</button></div>
          {hostApprovalComplete?
            <section className={'rounded-xl border p-5 text-sm '+
              (verifyResultKind==='success'?'border-green-200 bg-green-50 text-green-950':
                verifyResultKind==='review'?'border-amber-200 bg-amber-50 text-amber-950':
                'border-blue-200 bg-blue-50 text-blue-950')}>
              <div className="flex items-center gap-2">
                {verifyResultKind==='success'?<CheckCircle2 size={22}/>:<ShieldCheck size={22}/>}
                <h3 className="font-black text-base">
                  {hostApproving?'Athletics domain approved · checking coaching staff':
                    verifyResultKind==='success'?'Coaching staff imported':
                    verifyResultKind==='review'?'Athletics domain approved · staff review needed':
                    'Athletics domain approved · staff recheck queued'}
                </h3>
              </div>
              <p className="mt-2">Your independently verified university link and Super Owner approval are saved. Your coaching source and notes are preserved. You do not need to verify this domain again.</p>
              {hostApproving&&<p className="mt-3 font-semibold" role="status">Running the one-school quality check. This can take a few moments.</p>}
            </section>
          :<>
          {!staffStep&&verifyResultKind!=='success'&&activeVerification?.outcome==='verified'&&<div className={'rounded-xl border p-3 text-sm '+
            (activeVerification.recheck_status==='passed'?'border-green-200 bg-green-50 text-green-900':
              'border-amber-200 bg-amber-50 text-amber-950')}>
            <strong>Official source verification saved.</strong>
            <p className="mt-1">{activeVerification.recheck_status==='needs_review'
              ?'The automatic importer stopped; it did not reject your research. You can review and import the staff manually below.'
              :activeVerification.recheck_status==='passed'?'Coaching staff imported.'
              :'Import status: '+activeVerification.recheck_status.replaceAll('_',' ')}</p>
            {activeVerification.recheck_message&&<p className="mt-1 text-xs">{activeVerification.recheck_message}</p>}
          </div>}
          {needsHostApproval&&!hostEditing&&verifyResultKind!=='success'&&<section className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm">
            <h3 className="font-black text-slate-950">Validate the saved softball coaching staff</h3>
            <p className="mt-1 text-slate-700">You have already verified this official coaching page. RLTNL will use this exact URL to check each listed softball coach, their role, and any direct contact details. No other university pages will be searched.</p>
            <div className="mt-3 rounded-lg bg-white p-3">
              <p className="text-xs font-semibold text-slate-500">Your saved coaching page</p>
              <a className="mt-1 block break-all font-bold text-blue-700 underline" href={activeVerification?.source_url||'#'}
                target="_blank" rel="noopener noreferrer">{activeVerification?.source_url} <ExternalLink size={12} className="inline"/></a>
            </div>
            <label className="mt-3 flex items-start gap-2 rounded-lg border border-blue-200 bg-white p-3 text-sm">
              <input type="checkbox" className="mt-1" checked={hostConfirmed} disabled={hostApproving}
                onChange={e=>setHostConfirmed(e.target.checked)}/>
              <span>I confirm this is the official softball coaching page for <strong>{verifySchool.name}</strong> and authorize RLTNL to validate its staff using this saved URL. This does not approve any coach until the identity and quality checks pass.</span>
            </label>
            <p className="mt-2 text-xs text-slate-600">If the page blocks automated access or its staff cannot be reliably extracted, RLTNL will flag it for manual coach-by-coach review rather than substitute a different source.</p>
            {hostError&&<p className="mt-3 text-sm font-semibold text-red-700" role="alert">{hostError}</p>}
            <button type="button" className="mt-3 text-xs font-semibold text-slate-600 underline"
              disabled={hostApproving} onClick={()=>{setHostEditing(true);setHostConfirmed(false);}}>
              Saved coaching URL is wrong? Edit source instead
            </button>
          </section>}
          {!staffStep&&verifyResultKind!=='success'&&(!needsHostApproval||hostEditing)&&<>
          {compactRecovery&&selectedRecoveryCandidate?<section className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a className="inline-flex items-center gap-1 font-semibold text-blue-700 underline" href={selectedRecoveryCandidate.source_url} target="_blank" rel="noopener noreferrer">Open official coaching page <ExternalLink size={14}/></a>
              <button type="button" className="text-xs font-semibold text-slate-600 underline" disabled={verifySaving||sourceChecking}
                onClick={()=>setReviewOptionsOpen(true)}>Change source or status</button>
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[540px] text-left text-xs">
                <thead className="bg-slate-50 text-slate-600"><tr>
                  <th scope="col" className="px-3 py-2">Coach</th><th scope="col" className="px-3 py-2">Role</th>
                  <th scope="col" className="px-3 py-2">Email</th><th scope="col" className="px-3 py-2">Phone</th>
                </tr></thead>
                <tbody className="divide-y divide-slate-200">{selectedRecoveryCandidate.coaches.map((c,i)=><tr key={i}>
                  <td className="px-3 py-3 align-top font-semibold">{c.name}</td>
                  <td className="px-3 py-3 align-top">{c.title}</td>
                  <td className="break-all px-3 py-3 align-top">{c.email||<span className="text-slate-500">Not listed</span>}</td>
                  <td className="px-3 py-3 align-top whitespace-nowrap">{c.phone||<span className="text-slate-500">Not listed</span>}</td>
                </tr>)}</tbody>
              </table>
            </div>
            {verifyHead&&selectedRecoveryCandidate.coaches.some(c=>c.role==='head_coach'&&normalizedCoachName(c.name)!==normalizedCoachName(verifyHead))&&<p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">The previously saved head coach differs from the draft. Open Change source or status to review the saved name before proceeding.</p>}
            {selectedRecoveryCandidate.partial_directory&&<p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">This official directory may list only part of the staff. Check for missing coaches before approving.</p>}
            {selectedRecoveryCandidate.missing_existing.length>0&&<p className="text-xs text-slate-600">Existing coaches not shown: {selectedRecoveryCandidate.missing_existing.join(', ')}. The scan will not remove their records.</p>}
            <label className="flex items-start gap-2.5 rounded-lg bg-slate-50 p-3">
              <input id="verify-confirmation" type="checkbox" checked={verifyConfirmed}
                onChange={e=>{setVerifyConfirmed(e.target.checked);if(e.target.checked)setVerifyError('');}}
                disabled={verifySaving||sourceChecking} className="mt-1"/>
              <span>I checked the official school page and confirmed the listed softball coaching staff.</span>
            </label>
            <p className="text-xs text-slate-500">{verifySchool.status==='blocked'&&verifySchool.reason==='blocked'?'The site previously restricted automated access. Additional staff or contact checks may be required.':'RLTNL will recheck the source and apply the existing identity and contact quality checks before importing.'}</p>
          </section>:<>
          {selectedRecoveryCandidate&&reviewOptionsOpen&&verifyOutcome==='verified'&&!manualUrlOpen&&<button type="button" className="text-xs font-semibold text-slate-600 underline" onClick={()=>setReviewOptionsOpen(false)}>Back to coaching staff</button>}
          {eligibleRecovery(verifySchool)&&
            <section className="border-b pb-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-slate-900">{sourceChecking?'Searching official alternatives…':activeSourcePreview?.candidates.length?'Coaches found for review':'Official source discovery'}</h3>
                <button type="button" className="btn" disabled={sourceChecking||sourceBatch||verifySaving||verifySaved}
                  onClick={()=>void checkBlockedSource()}>{sourceChecking?'Searching…':'Search alternatives'}</button>
              </div>
              {sourceError&&<p className="mt-2 text-red-700" role="alert">{sourceError}</p>}
              {activeSourcePreview&&<div className="mt-2 space-y-2" role="status">
                <p className="text-slate-600">{activeSourcePreview.message}</p>
                {activeSourcePreview.candidates.map(candidate=><div key={candidate.source_url} className="border-b pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <a className="min-w-0 break-all font-semibold text-blue-700 underline" href={candidate.source_url} target="_blank" rel="noopener noreferrer">Open coaching listing <ExternalLink size={12} className="inline"/></a>
                    <button type="button" className="btn" disabled={verifySaved||verifySaving||verifyUrl===candidate.source_url} onClick={()=>{setVerifyUrl(candidate.source_url);setVerifyOutcome('verified');setVerifyConfirmed(false);setVerifyError('');setManualCoaches(draftRows(candidate));if(!verifySchool.verification?.head_coach_name)setVerifyHead(candidate.coaches.find(c=>c.role==='head_coach')?.name||'');}}>{verifyUrl===candidate.source_url?'Selected':'Use source'}</button>
                  </div>
                  {candidate.coaches.map(c=><p className="mt-1 text-xs" key={c.name}><strong>{c.name}</strong> · {c.title} · {c.email||'No email listed'}{c.phone?' · '+c.phone:''}</p>)}
                  {candidate.partial_directory&&<p className="mt-1 text-xs text-amber-800">Directory evidence may list only some coaches. Confirm the current staff before importing.</p>}
                  {candidate.missing_existing.length>0&&<p className="mt-2 text-xs">Not listed: {candidate.missing_existing.join(', ')}. Existing records will not be removed.</p>}
                </div>)}
                {activeSourcePreview.leads?.filter(url=>!activeSourcePreview.candidates.some(c=>c.source_url===url)&&url!==verifyUrl).map(url=><div key={url} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <a href={url} className="min-w-0 break-all text-blue-700 underline" target="_blank" rel="noopener noreferrer">{isCoachingLead(url)?'Open staff-page lead':'Open athletics website'} <span className="text-slate-500">({sourceHost(url)})</span> <ExternalLink size={12} className="inline"/></a>
                  {isCoachingLead(url)&&<button type="button" className="btn" disabled={verifySaved||verifySaving} onClick={()=>{setVerifyUrl(url);setVerifyOutcome('verified');setVerifyConfirmed(false);setVerifyError('');}}>Use source</button>}
                </div>)}
                <details className="text-xs text-slate-500"><summary className="cursor-pointer">Checked sources ({activeSourcePreview.checked.length})</summary>{activeSourcePreview.checked.map((item,i)=><p key={i} className="break-all">{item.url}: {item.result}</p>)}</details>
              </div>}
            </section>}
          {verifyError&&<div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-900">{verifyError}</div>}
          {sourceUnresolved?<div className="space-y-2">
            <p className="text-sm text-slate-600">{sourceChecking?'Searching official sources.':'No coaching staff source is ready to verify. Skip this school without changing its records.'}</p>
            <button type="button" className="text-sm font-semibold text-slate-700 underline" onClick={()=>setManualUrlOpen(true)}>Enter source manually or change status</button>
          </div>:<div>
            <label htmlFor="verify-url" className="mb-1 block text-sm font-bold">Official softball staff source</label>
            {verifyUrl.startsWith('https://')&&!manualUrlOpen&&eligibleRecovery(verifySchool)?
              <div className="flex flex-wrap items-center justify-between gap-2">
                <a href={verifyUrl} target="_blank" rel="noopener noreferrer" className="min-w-0 break-all text-sm font-semibold text-blue-700 underline">{verifyUrl} <ExternalLink size={12} className="inline"/></a>
                <button type="button" className="text-xs font-semibold text-slate-600 underline" disabled={verifySaving||verifySaved} onClick={()=>setManualUrlOpen(true)}>Change source</button>
              </div>:
              <input id="verify-url" type="url" required={verifyOutcome==='verified'} value={verifyUrl}
                onChange={e=>{setVerifyUrl(e.target.value);setVerifyConfirmed(false);setVerifyResult('');}}
                placeholder="https://schoolathletics.edu/sports/softball/coaches" className="input w-full" disabled={verifySaving||verifySaved}/>}
            <div className="mt-2 flex flex-wrap gap-4 text-xs">
              {manualUrlOpen&&verifyUrl.startsWith('https://')&&<a href={verifyUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-blue-700 underline">Open entered URL <ExternalLink size={12}/></a>}
              {(manualUrlOpen||verifySchool.status!=='blocked')&&<a href={'https://www.google.com/search?q='+encodeURIComponent(verifySchool.name+' softball coaches official athletics')}
                target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-blue-700 underline">Find official page <ExternalLink size={12}/></a>}
            </div>
          </div>}
          {!sourceUnresolved&&<>
          {diagnostics.some(x=>x.college_id===verifySchool.college_id)&&
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="font-bold text-slate-900">Read-only coaching preview · not yet verified</div>
              <p className="mt-1 text-slate-600">{diagnostics.find(x=>x.college_id===verifySchool.college_id)?.issue}</p>
              <p className="mt-1 text-slate-600">Check the official page yourself. These names were found by the parser, not approved as canonical records.</p>
              <div className="mt-2 space-y-1 text-slate-800">
                {diagnostics.find(x=>x.college_id===verifySchool.college_id)?.coaches.map((c,i)=>
                  <div key={i}>{c.name} · {c.title}</div>)}
              </div>
            </div>}
          <div>
            <label htmlFor="verification-result" className="mb-1 block text-sm font-bold">Source status</label>
            <select id="verification-result" className="input w-full" value={verifyOutcome} disabled={verifySaving||verifySaved}
              onChange={e=>{setVerifyOutcome(e.target.value);setVerifyConfirmed(false);setVerifyResult('');}}>
              <option value="verified">Correct official coaching page</option>
              <option value="incorrect_source">Incorrect or outdated source</option>
              <option value="unable_to_verify">Cannot access or verify</option>
              <option value="inactive_program">Softball program inactive</option>
            </select>
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold text-slate-600">Optional coach name &amp; notes</summary>
            <div className="mt-3 space-y-3">
          {verifyOutcome==='verified'&&<div>
            <label htmlFor="verify-head" className="mb-1 block text-sm font-bold">Current head coach <span className="font-normal text-slate-500">(optional)</span></label>
            <input id="verify-head" className="input w-full" value={verifyHead} maxLength={120}
              onChange={e=>setVerifyHead(e.target.value)} placeholder="First and last name" disabled={verifySaving||verifySaved}/>
            <p className="mt-1 text-xs text-slate-500">A suggested name comes from the unverified preview. Check it on the official page; the importer must match it or stop for review.</p>
          </div>}
          <div>
            <label htmlFor="verify-notes" className="mb-1 block text-sm font-bold">Verification notes <span className="font-normal text-slate-500">(optional)</span></label>
            <textarea id="verify-notes" rows={2} maxLength={1000} value={verifyNotes} disabled={verifySaving||verifySaved}
              onChange={e=>setVerifyNotes(e.target.value)} placeholder="For example: Head coach shown in the 2026 staff listing" className="input w-full resize-y"/>
          </div>
            </div>
          </details>
          {(verifyOutcome==='verified'||verifyOutcome==='inactive_program')&&<label className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-sm">
            <input id="verify-confirmation" type="checkbox" checked={verifyConfirmed}
              onChange={e=>{setVerifyConfirmed(e.target.checked);if(e.target.checked)setVerifyError('');}}
              disabled={verifySaving||verifySaved} aria-invalid={Boolean(verifyError&&!verifyConfirmed)}
              className="mt-1"/>
            <span>{verifyOutcome==='verified'
              ?'I checked this school’s official athletics or university source and confirm this source lists its softball coaching staff.'
              :'I checked an official school source indicating this softball program is inactive.'}</span>
          </label>}
          </>}
          </>}
          </>}
          {canManualImport&&verifyResultKind!=='success'&&<section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><h3 className="font-black text-slate-950">Coaching staff</h3>
                <a href={verifyUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-blue-700 underline">Open official coaching page <ExternalLink size={13}/></a></div>
              {!manualMode&&<button type="button" className="btn btn-red"
                onClick={()=>{setManualMode(true);setManualError('');}}>
                Review coaches <ArrowRight size={14}/></button>}
            </div>
            {manualMode&&<>
              <p className="mt-2 text-sm text-slate-600">{manualCoaches.length?'Review the staff below against the official page.':'Automated extraction could not finish. Paste the official listing once or add coach records manually.'}</p>
              {activeSourcePreview?.candidates.some(c=>c.source_url===verifyUrl&&c.partial_directory)&&<p className="mt-1 text-xs text-amber-800">This directory may list only part of the coaching staff. Review the listed coaches; existing records will not be removed.</p>}
              <details className="mt-4 border-b pb-4" open={manualCoaches.length===0||undefined}>
                <summary className="cursor-pointer text-sm font-semibold">Paste staff listing (fallback)</summary>
                <div className="mt-2">
                <label htmlFor="paste-staff" className="text-sm font-bold">Paste official coaching staff listing</label>
                <textarea id="paste-staff" className="input mt-2 w-full" rows={5} maxLength={20000} value={pasteStaff}
                  disabled={manualSaving} onChange={e=>setPasteStaff(e.target.value)} placeholder="Copy the coach rows or names, titles and contact details from the official page."/>
                <button type="button" className="btn mt-2" disabled={!pasteStaff.trim()||manualSaving} onClick={()=>{
                  const rows=staffFromSavedNotes(pasteStaff);
                  if(!rows.length){setManualError('No recognizable coach rows. Copy a table or name followed by title and optional email/phone.');return;}
                  setManualCoaches(rows);setManualConfirmed(false);setManualNoHeadConfirmed(false);setManualError('');
                }}>Extract coaches for review</button>
                <p className="mt-2 text-xs text-slate-600">Replaces draft rows only. Phone numbers are preview-only.</p>
                </div>
              </details>
              <div className="mt-3 space-y-3">{manualCoaches.map((c,i)=>
                <div key={i} className="border-b border-slate-200 pb-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">Coach {i+1}</span>
                    <button type="button" className="text-xs font-bold text-red-700 underline"
                      disabled={manualSaving}
                      onClick={()=>{setManualCoaches(rows=>rows.filter((_,j)=>j!==i));setManualConfirmed(false);setManualNoHeadConfirmed(false);}}>
                      Remove
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div><label className="text-xs font-semibold text-slate-700">Full name</label>
                      <input className="input w-full" value={c.name} maxLength={120} disabled={manualSaving}
                        onChange={e=>{setManualCoaches(rows=>rows.map((r,j)=>j===i?{...r,name:e.target.value,email_source_confirmed:false,head_coach_override_confirmed:false}:r));setManualConfirmed(false);setManualNoHeadConfirmed(false);}}
                        placeholder="First Last"/></div>
                    <div><label className="text-xs font-semibold text-slate-700">Coaching role</label>
                      <select className="input w-full" value={c.role} disabled={manualSaving}
                        onChange={e=>{setManualCoaches(rows=>rows.map((r,j)=>j===i?{...r,role:e.target.value,head_coach_override_confirmed:false}:r));setManualConfirmed(false);setManualNoHeadConfirmed(false);}}>
                        {manualRoleOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}
                      </select></div>
                    <div><label className="text-xs font-semibold text-slate-700">Official title</label>
                      <input className="input w-full" value={c.title} maxLength={120} disabled={manualSaving}
                        onChange={e=>{setManualCoaches(rows=>rows.map((r,j)=>j===i?{...r,title:e.target.value}:r));setManualConfirmed(false);setManualNoHeadConfirmed(false);}}
                        placeholder="Assistant Softball Coach"/></div>
                    {c.phone&&<div className="text-xs text-slate-600"><strong>Listed phone:</strong> {c.phone} (preview only)</div>}
                    <div><label className="text-xs font-semibold text-slate-700">Official email (optional)</label>
                      <input className="input w-full" type="email" value={c.email} disabled={manualSaving}
                        onChange={e=>{setManualCoaches(rows=>rows.map((r,j)=>j===i?{...r,email:e.target.value,email_source_confirmed:false}:r));setManualConfirmed(false);setManualNoHeadConfirmed(false);}}
                        placeholder="coach@university.edu"/>
                      {needsEmailSourceConfirmation(c.email,manualEmailHosts)&&
                        <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5">
                          <p className="text-xs font-bold text-amber-950">Different email domain — confirm official source</p>
                          <label className="mt-2 flex items-start gap-2 text-xs text-amber-950">
                            <input type="checkbox" className="mt-0.5" checked={c.email_source_confirmed}
                              disabled={manualSaving} onChange={e=>{
                                setManualCoaches(rows=>rows.map((r,j)=>j===i?{...r,email_source_confirmed:e.target.checked}:r));
                                setManualConfirmed(false);
                              }}/>
                            <span>I confirmed <strong>{c.email.trim()}</strong> is listed for <strong>{c.name||"this coach"}</strong> on the <a href={verifyUrl} target="_blank" rel="noopener noreferrer" className="font-bold underline">saved official softball staff page</a>.</span>
                          </label>
                        </div>}
                    </div>
                  </div>
                </div>)}</div>
              {hasHeadConflict&&<div className="mt-3 rounded-lg border border-amber-300 bg-white p-3">
                <p className="text-sm font-bold text-amber-950">Head coach needs your confirmation</p>
                <p className="mt-1 text-xs text-slate-700">Saved suggestion: <strong>{savedHeadName}</strong></p>
                <p className="mt-1 text-xs text-slate-700">Official staff review: <strong>{manualHead?.name}</strong></p>
                <label className="mt-2 flex items-start gap-2 text-xs text-amber-950">
                  <input type="checkbox" className="mt-0.5" checked={manualHead?.head_coach_override_confirmed===true}
                    disabled={manualSaving} onChange={e=>{
                      setManualCoaches(rows=>rows.map(r=>r.role==='head_coach'
                        ?{...r,head_coach_override_confirmed:e.target.checked}:r));
                      setManualConfirmed(false);
                    }}/>
                  <span>I confirmed <strong>{manualHead?.name}</strong> is the current head coach on the <a href={verifyUrl} target="_blank" rel="noopener noreferrer" className="font-bold underline">saved official softball staff page</a>. Replace the incorrect saved suggestion and retain the original value in the audit history.</span>
                </label>
              </div>}
              {needsNoHeadConfirmation&&<div className="mt-3 rounded-lg border border-amber-300 bg-white p-3">
                <p className="text-sm font-bold text-amber-950">No head coach listed on the official page</p>
                <p className="mt-1 text-xs text-slate-700">You can import the coaches who are listed without inventing a head coach. The missing head-coach information will be recorded for follow-up.</p>
                {savedHeadName.trim()&&<p className="mt-1 text-xs text-slate-700">Previously saved head-coach suggestion: <strong>{savedHeadName}</strong>. This suggestion will be retained in the source audit, not treated as a confirmed current head coach.</p>}
                <label className="mt-2 flex items-start gap-2 text-xs text-amber-950">
                  <input type="checkbox" className="mt-0.5" checked={manualNoHeadConfirmed}
                    disabled={manualSaving} onChange={e=>{setManualNoHeadConfirmed(e.target.checked);setManualConfirmed(false);}}/>
                  <span>I checked the <a href={verifyUrl} target="_blank" rel="noopener noreferrer" className="font-bold underline">saved official softball coaching staff page</a> and confirm it does not list a head coach at this time. Import only the coaches shown.</span>
                </label>
              </div>}
              {hasMultipleManualHeads&&<p className="mt-3 text-xs font-semibold text-red-700">Multiple head coaches require separate review. Do not guess which coach should be listed as head coach.</p>}
              {manualCoaches.length<8&&<button type="button" className="btn mt-3"
                disabled={manualSaving} onClick={()=>{setManualCoaches(rows=>[...rows,
                  {name:'',title:'Assistant Softball Coach',role:'assistant_coach',email:'',email_source_confirmed:false,head_coach_override_confirmed:false}]);setManualConfirmed(false);setManualNoHeadConfirmed(false);}}>
                Add another coach
              </button>}
              {manualCoaches.length>0&&<label className="mt-4 flex items-start gap-2.5 border-t pt-4 text-sm">
                <input type="checkbox" checked={manualConfirmed} disabled={manualSaving}
                  onChange={e=>setManualConfirmed(e.target.checked)} className="mt-1"/>
                <span>I checked <strong>each coach's name, coaching role, and any email entered</strong> against the official school page. Import these structured records and preserve any existing verified contacts.</span>
              </label>}
              {hasUnconfirmedNoHead&&<p className="mt-3 text-xs font-semibold text-amber-950">Confirm that the official page does not list a head coach before importing the available staff.</p>}
              {hasUnconfirmedHeadConflict&&<p className="mt-3 text-xs font-semibold text-amber-950">Confirm the corrected head coach on the official staff page before importing. The previous suggestion will be preserved in the source history.</p>}
              {hasUnconfirmedEmail&&<p className="mt-3 text-xs font-semibold text-amber-950">Confirm each different-domain email on the official coaching page before importing. Your confirmation will be recorded in the coach’s source history.</p>}
              {manualError&&<p className="mt-3 text-sm font-semibold text-red-700" role="alert">{manualError}</p>}
            </>}
          </section>}
          </>}
          {verifyError&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{verifyError}</div>}
          {verifyResult&&!staffStep&&<div role="status" className={'rounded-xl border p-3 text-sm '+
            (verifyResultKind==='success'?'border-green-200 bg-green-50 text-green-900':
              verifyResultKind==='review'?'border-amber-200 bg-amber-50 text-amber-900':
              'border-slate-200 bg-slate-50 text-slate-800')}>{verifyResult}</div>}
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t bg-white px-5 py-4 sm:px-6">
            {verifyResultKind==='success'?
              <>
                {nextReadySchool&&<button type="button" className="btn" disabled={verifySaving||manualSaving||hostApproving} onClick={()=>setVerifySchool(null)}>Close</button>}
                <button type="button" className="btn btn-red" disabled={verifySaving||manualSaving||hostApproving||sourceChecking}
                  onClick={()=>reviewNextReadySchool()}>
                  {nextReadySchool?'Review next school':'Done'} {nextReadySchool?<ArrowRight size={16}/>:<ShieldCheck size={16}/>}
                </button>
              </>:
            hostApprovalComplete?
              <>
                {liveAccessBlocked&&<button type="button" className="btn btn-red"
                  disabled={hostApproving||manualAccessPreparing||verifySaving}
                  onClick={()=>void continueSavedAccessReview()}>
                  <ShieldCheck size={16}/>{manualAccessPreparing?'Opening manual review…':'Review blocked staff manually'}
                </button>}
                <button type="button" className="btn"
                  disabled={hostApproving||manualAccessPreparing} onClick={()=>setVerifySchool(null)}>
                  {hostApproving?'Checking coaching staff…':'Close'}
                </button>
              </>:
            needsHostApproval&&!hostEditing&&!verifySaved?
              <>
                <p className="mr-auto max-w-64 self-center text-xs font-semibold text-slate-700" role="status">
                  {hostConfirmed?'Ready to check the saved coaching page.':'Confirm the saved softball coaching URL above to continue.'}
                </p>
                <button type="button" className="btn" disabled={hostApproving}
                  onClick={()=>setVerifySchool(null)}>Close</button>
                <button type="button" className="btn btn-red" disabled={hostApproving||!hostConfirmed}
                  onClick={()=>void validateSavedStaffSource()}>
                  <ShieldCheck size={16}/>{hostApproving?'Validating saved staff…':'Validate saved softball coaches'}
                </button>
              </>:
            manualMode&&canManualImport?
              <>
                <button type="button" className="btn" disabled={manualSaving}
                  onClick={()=>setVerifySchool(null)}>Close</button>
                <button type="button" className="btn btn-red" disabled={manualSaving||!manualConfirmed||manualCoaches.length===0||manualCoaches.some(c=>!c.name.trim()||!c.title.trim())||hasUnconfirmedEmail||hasUnconfirmedHeadConflict||hasUnconfirmedNoHead||hasMultipleManualHeads}
                  onClick={()=>void importManuallyVerifiedStaff()}>
                  <ShieldCheck size={16}/>{manualSaving?'Importing verified coaches…':manualCoaches.length?'Import '+manualCoaches.length+' coach'+(manualCoaches.length===1?'':'es'):'Import coaches'}
                </button>
              </>:
            sourceUnresolved?
              <>
                <button type="button" className="btn" onClick={()=>setVerifySchool(null)}>Close</button>
                <button type="button" className="btn btn-red" disabled={sourceChecking} onClick={()=>{
                  const i=attentionRecoverySchools.findIndex(s=>s.college_id===verifySchool.college_id);
                  const next=attentionRecoverySchools[i+1];if(next)openVerify(next);else setVerifySchool(null);
                }}>Skip school <ArrowRight size={15}/></button>
              </>:
            verifySaved?
              <>
                {nextQuality&&
                  <button type="button" className="btn" onClick={()=>reviewQualitySource(nextQuality)}>
                    {nextQuality.status==='candidate'?'Verify next school':'Investigate next school'} <ArrowRight size={15}/>
                  </button>}
                <button type="button" className="btn"
                  onClick={()=>setVerifySchool(null)}>
                  Close
                </button>
              </>:
              <>
                <button type="button" className="btn" disabled={verifySaving||sourceChecking}
                  onClick={()=>compactRecovery?reviewNextReadySchool(true):setVerifySchool(null)}>
                  {compactRecovery?'Skip school':'Cancel'}
                </button>
                <button type="submit" className="btn btn-red" disabled={verifySaving||sourceChecking||(compactRecovery&&!verifyConfirmed)}>
                  <ShieldCheck size={16}/>{verifySaving?'Checking staff…':
                    verifySchool.status==='blocked'&&verifySchool.reason==='blocked'&&verifyOutcome==='verified'
                      ?'Save source & review coaches':compactRecovery?'Approve & import':'Save verification'}
                </button>
              </>}
          </div>
        </form>
      </section>
    </div>}
{addSchool&&<AddCollegeCoachModal school={addSchool} onClose={()=>setAddSchool(null)} onAdded={message=>{setAddSchool(null);setMessage(message);void load()}}/>}
</AppShell>;
}
