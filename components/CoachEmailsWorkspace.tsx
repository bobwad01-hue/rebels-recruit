'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {ArrowRight,Mail,Search,Plus,ChevronDown,Archive,ArchiveRestore} from 'lucide-react';
import RecruitingEmailReader from '@/components/RecruitingEmailReader';
import {CollegeLogo} from '@/components/RebelsRecruitUI';
import {groupAdvisorCommunications,preferredConversationMessage,journeyEmailMessages,communicationDateLabel,communicationInRange,type AdvisorMessage,type JourneyEmailMessage} from '@/lib/advisor-communication-threads';
import {safeAttachmentMetadata} from '@/lib/recruiting-email-display';

type Mode='all'|'sent'|'received'|'follow'|'archived';
type Props={archivedIds?:string[];onArchive?:(id:string,archived:boolean)=>Promise<void>;rows:any[];readOnly:boolean;inEmailWorkspace?:boolean;parentView?:boolean;schoolLogos?:Record<string,{logo_url?:string|null;website?:string|null}>;timezone?:string;loading?:boolean;error?:string;limited?:boolean;reminderDetailsUnavailable?:boolean;onRetry?:()=>void;relationshipHref?:(id:string,kind:'coach'|'school')=>string};

export default function CoachEmailsWorkspace({rows,readOnly,parentView=false,schoolLogos={},inEmailWorkspace=false,timezone,loading,error,limited,reminderDetailsUnavailable,onRetry,relationshipHref,archivedIds=[],onArchive}:Props){
 const [mode,setMode]=useState<Mode>(inEmailWorkspace?'sent':'all'),[range,setRange]=useState('90'),[query,setQuery]=useState(''),[selected,setSelected]=useState(''),[open,setOpen]=useState('');
 const [savingArchive,setSavingArchive]=useState(false),[archiveError,setArchiveError]=useState(''),[archiveNotice,setArchiveNotice]=useState('');
 const archiveSet=useMemo(()=>new Set(archivedIds),[archivedIds]);
 const reader=useRef<HTMLElement>(null);const listRef=useRef<HTMLDivElement>(null);
 const emails=useMemo(()=>journeyEmailMessages(rows),[rows]);
 const byId=useMemo(()=>new Map(emails.map(m=>[m.id,m])),[emails]);
 const rawById=useMemo(()=>new Map(rows.map(r=>[String(r.id),r])),[rows]);
 const threads=useMemo(()=>groupAdvisorCommunications(emails,{ignoreAcknowledgments:inEmailWorkspace}),[emails,inEmailWorkspace]);
 const due=(m:AdvisorMessage)=>byId.get(m.id)?.followUpDue;
 const hasFollow=(t:typeof threads[number])=>t.needsAttention||t.messages.some(m=>!!due(m));
 const isArchived=(t:typeof threads[number])=>inEmailWorkspace&&archiveSet.has(t.latest.id);
 const visible=threads.filter(t=>communicationInRange(t.lastActivity,range)&&(mode==='all'||(mode==='archived'?isArchived(t):!isArchived(t)&&(mode==='follow'?hasFollow(t):t.messages.some(m=>m.direction===mode))))&&(!query.trim()||t.messages.some(m=>[m.schoolName,m.coachName,m.subject,m.body,m.summary].some(v=>String(v||'').toLowerCase().includes(query.trim().toLowerCase())))));
 const current=visible.find(t=>t.id===selected)||visible[0];
 const defaultOpen=preferredConversationMessage(current,inEmailWorkspace&&mode!=='archived'?mode:'all');
 const openId=open&&current?.messages.some(m=>m.id===open)?open:open==='closed'?'':defaultOpen||current?.latest.id;
 useEffect(()=>{setOpen('');reader.current?.scrollTo({top:0});},[current?.id,mode]);
 useEffect(()=>{if(parentView)listRef.current?.scrollTo({top:0});},[parentView,mode,range,query]);
 const date=(s:string)=>communicationDateLabel(s,timezone);
 const relation=(m:AdvisorMessage)=>m.coachId?(relationshipHref?.(m.coachId,'coach')||(!readOnly?'/coaches/'+encodeURIComponent(m.coachId):null)):m.collegeId?(relationshipHref?.(m.collegeId,'school')||(!readOnly?'/colleges/'+encodeURIComponent(m.collegeId):null)):null;
 const logHref=(m?:AdvisorMessage)=>'/activity/new?'+new URLSearchParams({type:'Email Received',initiated:'Coach',...(inEmailWorkspace?{returnTo:'email-history'}:{}),...(m?.collegeId?{college:m.collegeId}:{}),...(m?.coachId?{coach:m.coachId}:{})}).toString();
 const modes:{key:Mode;label:string}[]=inEmailWorkspace?[{key:'sent',label:'Sent'},{key:'received',label:'Received'},...(!readOnly?[{key:'follow' as const,label:'Needs Follow Up'}]:[]),{key:'archived',label:'Archived'},{key:'all',label:'All'}]:[{key:'all',label:'All conversations'},{key:'sent',label:'Sent'},{key:'received',label:'Received'},...(!readOnly?[{key:'follow' as const,label:'Needs Follow-Up'}]:[])];
 async function changeArchive(){
  if(!current||!onArchive||readOnly||savingArchive)return;
  const archived=!isArchived(current);
  setSavingArchive(true);setArchiveError('');setArchiveNotice('');
  try{await onArchive(current.latest.id,archived);setSelected('');setOpen('');setArchiveNotice(archived?'Conversation archived.':'Conversation restored.');}
  catch(e){setArchiveError(e instanceof Error?e.message:'Unable to update the archive. Please try again.');}
  finally{setSavingArchive(false);}
 }
 const selectThread=(id:string)=>{setSelected(id);setOpen('');};
 if(loading)return <div className="card p-10 text-center muted">Loading coach emails...</div>;
 if(error)return <div role="alert" className="card p-5 text-sm text-red-700">{error}{onRetry&&<button type="button" className="btn ml-3" onClick={onRetry}>Try Again</button>}</div>;
 return <section aria-label="Recorded coach emails">
  {!readOnly&&!inEmailWorkspace&&<div className="mb-4 flex flex-wrap justify-end gap-2"><Link href={logHref()} className="btn"><Plus size={16}/>Log Coach Reply</Link><Link href="/compose-email" className="btn btn-red"><Mail size={16}/>New Email</Link></div>}
  {limited&&<p role="status" className="mb-3 text-xs text-amber-800">Older Journey records may not be included.</p>}
  {!readOnly&&reminderDetailsUnavailable&&<p role="status" className="mb-3 text-xs text-amber-800">Some follow-up reminders could not be loaded.</p>}
  {archiveError&&<p role="alert" className="mb-3 text-sm text-red-700">{archiveError}</p>}
  {archiveNotice&&<p role="status" className="mb-3 text-sm text-slate-600">{archiveNotice}</p>}
  <div className="card overflow-hidden">
   <div className={"border-b border-slate-200 px-4 "+(parentView?"pt-2.5":"pt-4")}>
    <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_180px] items-center gap-2"><div className="relative min-w-0"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input aria-label="Search coach emails" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search schools, coaches, subjects..." className="input w-full !pl-9"/></div><select aria-label="Email time period" className="input w-full" value={range} onChange={e=>setRange(e.target.value)}><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="all">All time</option></select></div>
    <div className={"flex gap-4 overflow-x-auto "+(parentView?"mt-1.5":"mt-3")} aria-label="Email filters">{modes.map(t=><button type="button" key={t.key} aria-pressed={mode===t.key} onClick={()=>{setMode(t.key);setSelected('');setOpen('');setArchiveNotice('');setArchiveError('');if(t.key==='archived')setRange('all')}} className={'shrink-0 border-b-2 text-sm font-semibold '+(parentView?'py-2 ':'py-3 ')+(mode===t.key?'border-red-600 text-red-700':'border-transparent text-slate-600')}>{t.label}</button>)}</div>
   </div>
   <div data-parent-email-panes={parentView?true:undefined} className={"grid min-w-0 lg:grid-cols-[minmax(250px,40%)_minmax(0,1fr)] "+(parentView?"lg:h-[max(20rem,calc(100dvh-20rem))] lg:min-h-0":"")}>
    <div className={"min-w-0 border-b lg:border-b-0 lg:border-r border-slate-200 "+(parentView?"flex flex-col min-h-0":"")}>
     <div className={"border-b px-4 text-sm font-bold shrink-0 "+(parentView?"py-2":"py-3")}>Conversations <span className="ml-2 text-xs font-normal text-slate-500">{visible.length}</span></div>
     <div ref={listRef} className={"max-h-[320px] overflow-y-auto divide-y divide-slate-200 "+(parentView?"lg:max-h-none lg:flex-1 lg:min-h-0 lg:overscroll-contain":"lg:max-h-[640px]")}>{visible.map(t=><button key={t.id} type="button" aria-pressed={current?.id===t.id} onClick={()=>selectThread(t.id)} className={'w-full px-4 text-left hover:bg-slate-50 '+(parentView?'py-2 ':'py-3 ')+(current?.id===t.id?'bg-red-50/60':'')}><div className={parentView?"flex items-start gap-2":""}>{parentView&&<CollegeLogo key={[t.latest.collegeId||t.schoolName,schoolLogos[t.latest.collegeId||'']?.logo_url,schoolLogos[t.latest.collegeId||'']?.website].join(':')} name={t.schoolName} logoUrl={schoolLogos[t.latest.collegeId||'']?.logo_url} website={schoolLogos[t.latest.collegeId||'']?.website} size="md"/>}<div className="min-w-0 flex-1"><div className="flex flex-wrap items-baseline justify-between gap-x-2"><span className="font-bold text-sm text-slate-900 break-words">{t.schoolName}</span><span className="text-[11px] text-slate-500">{date(t.lastActivity)}</span></div><p className={parentView?"text-xs text-slate-600":"text-xs text-slate-600 mt-1"}>{t.coachName}</p><p title={t.subject} className={parentView?"mt-1 text-xs leading-5 break-words line-clamp-2":"mt-2 text-sm break-words line-clamp-2"}>{t.subject}</p></div></div>{isArchived(t)&&<p className="mt-2 text-xs text-slate-500">Archived</p>}{!readOnly&&hasFollow(t)&&<p className="mt-2 text-xs font-semibold text-amber-800">{inEmailWorkspace?'Needs follow-up':'Follow-up recorded'}</p>}</button>)}{!visible.length&&<div className="p-6 text-center text-sm text-slate-500">{mode==='archived'?'No archived conversations match these filters.':emails.length?'No conversations match these filters.':'No coach emails recorded yet.'}</div>}</div>
    </div>
    <section ref={reader} className={"min-w-0 p-4 lg:overflow-y-auto "+(parentView?"lg:min-h-0 lg:overscroll-contain":"sm:p-5 lg:max-h-[690px]")} aria-label="Conversation history">
     {current?<><h2 className={parentView?"text-base font-bold break-words leading-snug":"text-lg font-black break-words"}>{current.subject}</h2><p className={(parentView?"mt-1":"mt-2")+" text-sm font-bold"}>{current.schoolName}</p><p className="text-sm text-slate-600">{current.coachName}</p><div className={(parentView?"mt-2":"mt-3")+" flex flex-wrap gap-2"}>{relation(current.latest)&&<Link href={relation(current.latest)!} className={parentView?"btn text-xs !min-h-8 !py-1.5":"btn text-xs"}>View Relationship <ArrowRight size={14}/></Link>}{!readOnly&&<Link href={logHref(current.latest)} className="btn text-xs">Log Coach Reply</Link>}{inEmailWorkspace&&!readOnly&&onArchive&&<button type="button" className="btn text-xs" disabled={savingArchive} onClick={()=>void changeArchive()}>{isArchived(current)?<ArchiveRestore size={15}/>:<Archive size={15}/>} {isArchived(current)?'Restore':'Archive'}</button>}</div>
      {!readOnly&&current.suggestedNextAction&&<p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{current.suggestedNextAction}</p>}
      <h3 className={(parentView?"mt-3":"mt-5")+" border-b pb-2 text-sm font-black"}>Conversation history</h3>
      <div className="divide-y divide-slate-200">{current.messages.map(m=>{const details=byId.get(m.id) as JourneyEmailMessage,expanded=openId===m.id,metadata=safeAttachmentMetadata(rawById.get(m.id)?.gmail_intelligence?.extracted_data);return <article key={m.id} className={parentView?"py-2":"py-3"}><button type="button" aria-expanded={expanded} onClick={()=>setOpen(expanded?'closed':m.id)} className="flex w-full items-start justify-between gap-2 text-left"><span className="min-w-0"><span className="flex flex-wrap items-center gap-2"><span className={'rounded-full px-2 py-0.5 text-[10px] font-black uppercase '+(m.direction==='received'?'bg-blue-50 text-blue-700':'bg-slate-100 text-slate-700')}>{m.direction==='received'?'Coach email':m.sentByAdvisor?'Advisor sent':'Athlete sent'}</span><span className="text-xs text-slate-500">{date(m.timestamp)}</span>{details.imported&&<span className="text-xs text-slate-500">Imported history</span>}</span>{m.subject!==current.subject&&<span className="mt-1 block text-sm font-semibold break-words">{m.subject}</span>}</span><ChevronDown size={16} className={'shrink-0 text-slate-500 '+(expanded?'rotate-180':'')}/></button>
       {expanded&&<><RecruitingEmailReader key={m.id} body={m.body} bodyHtml={m.bodyHtml} summary={m.summary} attachments={metadata.attachments} attachmentMetadataChecked={metadata.checked} embedded dense={parentView} />{m.body&&m.summary&&<p className="mt-3 whitespace-pre-wrap break-words text-sm text-slate-600">{m.summary}</p>}{!readOnly&&<div className="mt-4 flex flex-wrap items-center gap-2">{details.followUpDue&&<span className="text-xs font-semibold text-amber-800">Follow-up: {date(details.followUpDue)}</span>}{!details.imported&&m.source==='manual'?<Link href={'/activity/'+encodeURIComponent(m.id)+'/edit'} className="btn text-xs">{details.followUpDue?'Edit Follow-Up':'Set Follow-Up'}</Link>:<Link href={'/activity/'+encodeURIComponent(m.id)} className="btn text-xs">View Details</Link>}</div>}</>}
      </article>})}</div>
     </>:<div className="flex min-h-[200px] flex-col items-center justify-center gap-2 text-sm text-slate-500"><Mail size={24}/>Choose a conversation</div>}
    </section>
   </div>
  </div>
 </section>;
}
