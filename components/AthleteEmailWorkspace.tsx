'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {History,SquarePen,Plus,Mail,FileText} from 'lucide-react';
import EmailDraftsPanel from '@/components/EmailDraftsPanel';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import WorkspaceTabs from '@/components/WorkspaceTabs';
import RecruitingQuickComposer from '@/components/RecruitingQuickComposer';
import CoachEmailsWorkspace from '@/components/CoachEmailsWorkspace';
import GoogleWorkspaceSettings from '@/components/GoogleWorkspaceSettings';
import {DEFAULT_TIMEZONE} from '@/lib/us-timezones';
import {DATA_CHANGED_EVENT} from '@/lib/feedback';

type EmailTab='compose'|'drafts'|'history'|'google';
export default function AthleteEmailWorkspace(){
 const router=useRouter(),sp=useSearchParams();
 const previewAthlete=sp.get('previewRole')==='athlete'?sp.get('previewAthlete')||'':'';
 const previewReadOnly=!!previewAthlete;
 const tab:EmailTab=sp.get('tab')==='google'?'google':sp.get('tab')==='history'?'history':sp.get('tab')==='drafts'&&!previewReadOnly?'drafts':'compose';
 const [busy,setBusy]=useState(false),[rows,setRows]=useState<any[]>([]),[timezone,setTimezone]=useState(DEFAULT_TIMEZONE),[loading,setLoading]=useState(true),[error,setError]=useState(''),[limited,setLimited]=useState(false),[reminderDetailsUnavailable,setReminderDetailsUnavailable]=useState(false);
 const [archivedIds,setArchivedIds]=useState<string[]>([]);
 const [draftId,setDraftId]=useState(''),[attachmentCount,setAttachmentCount]=useState(0),[draftStorageFailed,setDraftStorageFailed]=useState(false);
 useEffect(()=>{if(!previewReadOnly)setDraftId(crypto.randomUUID())},[previewReadOnly]);
 const requestVersion=useRef(0);
 const loadHistory=useCallback(async()=>{
  const version=++requestVersion.current;
  setLoading(true);setError('');
  try{
   const qs=new URLSearchParams();
   if(previewAthlete){qs.set('previewRole','athlete');qs.set('previewAthlete',previewAthlete)}
   qs.set('emailHistory','1');
   const res=await fetch('/api/journey?'+qs.toString(),{cache:'no-store'});
   const payload=await res.json().catch(()=>({}));
   if(!res.ok)throw Error(payload.error||'Email history is temporarily unavailable.');
   if(version!==requestVersion.current)return;
   setRows(payload.activities||[]);setArchivedIds(payload.archivedEmailIds||[]);setTimezone(payload.timezone||DEFAULT_TIMEZONE);setLimited(!!payload.truncated);setReminderDetailsUnavailable(!!payload.reminderDetailsUnavailable);
  }catch(e){if(version===requestVersion.current){setRows([]);setError(e instanceof Error?e.message:'Email history is temporarily unavailable.')}}
  finally{if(version===requestVersion.current)setLoading(false)}
 },[previewAthlete]);
 useEffect(()=>{
  if(tab!=='history')return;
  void loadHistory();
  const changed=(e:Event)=>{if(['interaction','reminder','connection','coach'].includes((e as CustomEvent).detail?.entity))void loadHistory()};
  window.addEventListener(DATA_CHANGED_EVENT,changed);
  return()=>{requestVersion.current++;window.removeEventListener(DATA_CHANGED_EVENT,changed)};
 },[tab,loadHistory]);
 async function archiveConversation(id:string,archived:boolean){
  if(previewReadOnly)throw Error('Read-only preview.');
  const res=await fetch('/api/email-history/archive',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,archived})});
  const payload=await res.json().catch(()=>({}));
  if(!res.ok)throw Error(payload.error||'Unable to update the archive.');
  setArchivedIds(previous=>archived?[...new Set([...previous,id])]:previous.filter(value=>value!==id));
 }
 function changeTab(next:EmailTab){
  if(next===tab||busy)return;
  const qs=new URLSearchParams(sp.toString());
  qs.delete('google');
  if(next!=='compose')qs.set('tab',next);else qs.delete('tab');
  router.push('/compose-email'+(qs.size?'?'+qs.toString():''),{scroll:false});
 }
 function openDraft(id?:string){
  if(busy)return;
  if(id!==draftId){
   if((attachmentCount||draftStorageFailed)&&!window.confirm('Switch emails? Unsaved changes or attachments in the current email may be lost.'))return;
   setAttachmentCount(0);setDraftStorageFailed(false);setDraftId(id||crypto.randomUUID());
  }
  changeTab('compose');
 }
 function deletedActiveDraft(){setAttachmentCount(0);setDraftStorageFailed(false);setDraftId(crypto.randomUUID())}
 return <>
  <PageHeader title="Recruiting Email" subtitle="Email college coaches and manage your recruiting conversations."/>
  <WorkspaceTabs tabs={[{value:'compose',label:'Compose',icon:SquarePen},...(!previewReadOnly?[{value:'drafts' as const,label:'Drafts',icon:FileText}]:[]),{value:'history',label:'Email History',icon:History},{value:'google',label:'Google Connection',icon:Mail}]} value={tab} onChange={changeTab} label="Email views" actions={tab==='history'&&!previewReadOnly?<Link href={'/activity/new?'+new URLSearchParams({type:'Email Received',initiated:'Coach',returnTo:'email-history'}).toString()} className="btn"><Plus size={16}/>Log Coach Reply</Link>:undefined}>
   {/* Keep the same composer mounted through tab changes, including attachments
       that cannot be persisted to local storage. Never mount it in owner preview. */}
   {!previewReadOnly&&draftId&&<div hidden={tab!=='compose'} className={tab==='compose'?'':'hidden'}><RecruitingQuickComposer workspaceHeader key={draftId} workspaceDraftId={draftId} onBusyChange={setBusy} onAttachmentCountChange={setAttachmentCount} onDraftStorageFailure={setDraftStorageFailed}/></div>}
   {!previewReadOnly&&tab==='drafts'&&<EmailDraftsPanel activeId={draftId} onResume={openDraft} onNew={()=>openDraft()} onDeleteActive={deletedActiveDraft} busy={busy}/>}
   {previewReadOnly&&tab==='compose'&&<div className="card p-5 text-sm text-slate-600">Email composition is unavailable in read-only preview.</div>}
   {tab==='history'&&<CoachEmailsWorkspace rows={rows} readOnly={previewReadOnly} timezone={timezone} loading={loading} error={error} limited={limited} reminderDetailsUnavailable={reminderDetailsUnavailable} onRetry={loadHistory} archivedIds={archivedIds} onArchive={previewReadOnly?undefined:archiveConversation} inEmailWorkspace/>}
   {tab==='google'&&(previewReadOnly?<div className="card p-5 text-sm text-slate-600">Google connection management is unavailable in read-only preview.</div>:<GoogleWorkspaceSettings inEmailWorkspace oauthResult={sp.get('google')}/>)}
  </WorkspaceTabs>
 </>;
}
