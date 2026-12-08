'use client';
import {useState,useRef,useEffect,type ReactNode} from 'react';
import Link from 'next/link';
import {createPortal} from 'react-dom';
import {useRouter} from 'next/navigation';
import {createClient} from '@/lib/supabase-browser';
import {Ellipsis,MessageSquare,ShieldCheck,X,CalendarDays,ChevronLeft,ChevronRight,CheckCircle2,BookOpen,HandCoins,Lightbulb} from 'lucide-react';
type School={id:string;name:string;offer:boolean};
type Intent='guidance'|'school'|'offer'|'checkin';
const labels:Record<Intent,string>={guidance:'Request Recruiting Guidance',school:'Request School Feedback',offer:'Request Offer Feedback',checkin:'Request a Recruiting Check-In'};
function Dialog({title,children,onClose}:{title:string;children:ReactNode;onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{ref.current?.showModal()},[]);
 return createPortal(<dialog ref={ref} onClick={e=>e.stopPropagation()} onCancel={e=>{e.preventDefault();onClose()}} aria-label={title} className="rr-support-dialog w-[calc(100%_-_2rem)] max-w-lg overflow-auto rounded-2xl border bg-white p-5 shadow-xl backdrop:bg-slate-950/50 fixed inset-0 m-auto h-fit max-h-[calc(100dvh-2rem)] overscroll-contain"><div className="flex items-center justify-between gap-3 mb-4"><h2 className="text-lg font-black break-words">{title}</h2><button type="button" className="btn !p-2" aria-label="Close" onClick={onClose}><X size={17}/></button></div>{children}</dialog>,document.body);
}
export function AccessModal({name,email,children}:{name:string;email?:string|null;children:ReactNode}){
 const [open,setOpen]=useState(false);
 return <><button type="button" className="btn !text-xs" onClick={()=>setOpen(true)}><ShieldCheck size={15}/>View Access</button>{open&&<Dialog title={name+' · Access'} onClose={()=>setOpen(false)}>{email&&<p className="text-sm text-slate-600 break-all mb-4">{email}</p>}<div className="space-y-2 text-sm text-slate-600">{children}</div><div className="flex justify-end mt-4"><button type="button" className="btn" onClick={()=>setOpen(false)}>Close</button></div></Dialog>}</>;
}

// Inline calendar: choosing or leaving a date can only update local form state.
function localDay(d:Date){return String(d.getFullYear()).padStart(4,'0')+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function CheckInDateTime({day,hour,minute,period,onDay,onHour,onMinute,onPeriod,disabled}:{day:string;hour:string;minute:string;period:string;onDay:(s:string)=>void;onHour:(s:string)=>void;onMinute:(s:string)=>void;onPeriod:(s:string)=>void;disabled:boolean}){
 const [month,setMonth]=useState(()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),1)});
 const [expanded,setExpanded]=useState(false);
 const first=month.getDay(),days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
 const today=localDay(new Date());
 return <fieldset disabled={disabled} className="space-y-2"><legend className="text-sm font-semibold mb-1">Proposed date and time (optional)</legend>
 <div className="flex items-center gap-2"><button type="button" className="btn flex-1 justify-start" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}><CalendarDays size={16}/>{day?new Date(day+'T12:00:00').toLocaleDateString('en-US',{dateStyle:'long'}):'Choose a date'}</button>{day&&<button type="button" className="btn !text-xs" onClick={()=>{onDay('');onHour('');onMinute('00');onPeriod('AM');setExpanded(false)}}>Clear</button>}</div>
 {expanded&&<div className="rounded-xl border bg-white p-3 max-w-sm"><div className="flex items-center justify-between mb-2"><button type="button" className="btn !p-1.5" aria-label="Previous month" onClick={()=>setMonth(m=>new Date(m.getFullYear(),m.getMonth()-1,1))}><ChevronLeft size={16}/></button><span className="text-sm font-bold" aria-live="polite">{month.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</span><button type="button" className="btn !p-1.5" aria-label="Next month" onClick={()=>setMonth(m=>new Date(m.getFullYear(),m.getMonth()+1,1))}><ChevronRight size={16}/></button></div><div className="grid grid-cols-7 gap-1 text-center">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(w=><span key={w} className="text-xs text-slate-500">{w}</span>)}{Array.from({length:first},(_,i)=><span key={'blank'+i}/>)}{Array.from({length:days},(_,i)=>{const date=localDay(new Date(month.getFullYear(),month.getMonth(),i+1));return <button key={date} type="button" aria-pressed={day===date} aria-label={new Date(date+'T12:00:00').toLocaleDateString('en-US',{dateStyle:'full'})} disabled={date<today} className={'rounded-md py-1.5 text-sm disabled:opacity-35 '+(day===date?'bg-red-600 text-white font-bold':'hover:bg-slate-100')} onClick={()=>{onDay(date);setExpanded(false)}}>{i+1}</button>})}</div></div>}
 {day&&<div className="grid grid-cols-3 gap-2"><label className="text-xs font-semibold">Hour<select className="input w-full mt-1" value={hour} onChange={e=>onHour(e.target.value)}><option value="">Hour</option>{Array.from({length:12},(_,i)=><option key={i+1} value={String(i+1)}>{i+1}</option>)}</select></label><label className="text-xs font-semibold">Minute<select className="input w-full mt-1" value={minute} onChange={e=>onMinute(e.target.value)}>{Array.from({length:60},(_,i)=>String(i).padStart(2,'0')).map(v=><option key={v} value={v}>{v}</option>)}</select></label><label className="text-xs font-semibold">AM / PM<select className="input w-full mt-1" value={period} onChange={e=>onPeriod(e.target.value)}><option>AM</option><option>PM</option></select></label></div>}
 <p className="text-xs text-slate-500">This is a scheduling request, not a confirmed calendar event.</p></fieldset>
}

export function MemberControls({actor,recipient,name,email,kind,schools,access,revoke}:{actor:string;recipient:string;name:string;email?:string|null;kind:'family'|'advisor';schools:School[];access:ReactNode;revoke:ReactNode}){
 const router=useRouter(),menu=useRef<HTMLDetailsElement>(null);
 const [intent,setIntent]=useState<Intent|null>(null),[school,setSchool]=useState(''),[note,setNote]=useState(''),[day,setDay]=useState(''),[hour,setHour]=useState(''),[minute,setMinute]=useState('00'),[period,setPeriod]=useState('AM'),[sentConversation,setSentConversation]=useState<string|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);const lock=useRef(false);
 function open(i:Intent){menu.current?.removeAttribute('open');setIntent(i);setSchool('');setNote('');setDay('');setHour('');setMinute('00');setPeriod('AM');setSentConversation(null);setError('')}
 const when=day&&hour?day+'T'+String(Number(hour)%12+(period==='PM'?12:0)).padStart(2,'0')+':'+minute:'';
 function requestText(){if(!intent||intent==='checkin'&&day&&!hour)return '';const selected=schools.find(s=>s.id===school);if((intent==='school'||intent==='offer')&&!selected)return '';if(intent==='offer'&&!selected?.offer)return '';
  const initial=intent==='guidance'?'Could we review my recruiting progress and what I should focus on next?':intent==='school'?'Could you share your feedback on '+selected?.name+' and what my next steps should be?':intent==='offer'?'Could we discuss my offer from '+selected?.name+' and what I should consider before making a decision?':'Could we schedule a recruiting check-in?'+(when?' My suggested time is '+new Date(when).toLocaleString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})+' ('+Intl.DateTimeFormat().resolvedOptions().timeZone+'). Please let me know if that works for you.':' What time works for you?');
  return initial+(note.trim()?'\n\n'+note.trim():'');
 }
 async function proceed(){
  const body=requestText();if(!body||lock.current||sentConversation)return;
  lock.current=true;setBusy(true);setError('');
  try{
   const db=createClient();const {data:{user},error:authError}=await db.auth.getUser();
   if(authError||user?.id!==actor)throw Error('Please sign in again.');
   if(intent==='checkin'){
    const start=when?new Date(when):null;if(start&&(!Number.isFinite(start.getTime())||start.getTime()<=Date.now()))throw Error('Choose a future date and time.');
    const result=await db.rpc('request_recruiting_checkin',{p_recipient:recipient,p_body:body,p_start:start?.toISOString()||null});
    if(result.error||!result.data)throw Error(result.error?.message||'Check-in could not be sent.');
    setSentConversation(String(result.data));return;
   }
   const {data:conversationId,error:conversationError}=await db.rpc('start_advisor_conversation',{target_user_ids:[recipient],conversation_type_in:'direct',conversation_subject:null});
   if(conversationError||!conversationId)throw Error('This member is not currently available for messaging.');
   const {error:sendError}=await db.from('advisor_messages').insert({conversation_id:conversationId,sender_user_id:actor,body});
   if(sendError)throw Error('Request could not be sent. Your proposed time and notes are retained.');
   setSentConversation(String(conversationId));
  }catch(e){setError(e instanceof Error?e.message:'Request could not be sent. Please try again.')}
  finally{lock.current=false;setBusy(false)}
 }
 const choices=intent==='offer'?schools.filter(s=>s.offer):schools;
 return <><div className="flex flex-wrap items-center gap-2 border-t pt-3"><Link href={'/messages?to='+encodeURIComponent(recipient)} className="btn !text-xs"><MessageSquare size={15}/>Message</Link><AccessModal name={name} email={email}>{access}</AccessModal><details ref={menu} data-action-menu className="rr-support-member-menu relative ml-auto"><summary className="btn !p-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden" aria-label={'More actions for '+name}><Ellipsis size={17}/></summary><div className="absolute right-0 top-full mt-1 z-30 w-64 rounded-xl border bg-white p-2 shadow-lg space-y-1">{(['guidance','school','offer','checkin'] as Intent[]).map(i=><button key={i} type="button" onClick={()=>open(i)} className="w-full text-left rounded-lg px-3 py-2 text-sm font-semibold hover:bg-slate-50 flex gap-2 items-center">{i==='guidance'?<Lightbulb size={15}/>:i==='school'?<BookOpen size={15}/>:i==='offer'?<HandCoins size={15}/>:<CalendarDays size={15}/>} {labels[i]}</button>)}<div className="border-t pt-2">{revoke}</div></div></details></div>
 {intent&&<Dialog title={labels[intent]} onClose={()=>{if(!busy)setIntent(null)}}>{sentConversation?<div className="space-y-4"><div role="status" className="flex items-start gap-2 rounded-lg bg-green-50 p-3 text-green-800"><CheckCircle2 size={20}/><div><p className="font-bold">Request sent</p><p className="text-sm">Your request was sent to {name}.</p></div></div><div className="flex justify-end flex-wrap gap-2"><button type="button" className="btn" onClick={()=>setIntent(null)}>Done</button><button type="button" className="btn btn-red" onClick={()=>router.push('/messages?conversation='+encodeURIComponent(sentConversation))}>View Conversation</button></div></div>:<><p className="text-sm text-slate-600 mb-3">To: <strong>{name}</strong> · {kind==='family'?'Parent / Guardian':'Recruiting Advisor'}</p>{(intent==='school'||intent==='offer')&&<label className="block text-sm font-semibold">School<select className="input w-full mt-1" disabled={busy} value={school} onChange={e=>setSchool(e.target.value)}><option value="">Choose a school</option>{choices.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>{!choices.length&&<p className="text-xs text-slate-500 mt-1">{intent==='offer'?'Record an offer in My Offers first.':'Add a school to Connections first.'}</p>}</label>}{intent==='checkin'&&<CheckInDateTime day={day} hour={hour} minute={minute} period={period} onDay={setDay} onHour={setHour} onMinute={setMinute} onPeriod={setPeriod} disabled={busy}/>}<label className="block text-sm font-semibold mt-3">Additional context (optional)<textarea className="input w-full mt-1" rows={3} maxLength={1000} disabled={busy} value={note} onChange={e=>setNote(e.target.value)}/></label><p className="text-xs text-slate-500 mt-3">{intent==='offer'?'No private offer documents or amounts will be attached. Only include information you choose to share.':'Review your request below before sending.'}</p>{requestText()&&<div className="mt-3 rounded-lg border bg-slate-50 p-3 text-sm whitespace-pre-wrap"><p className="mb-1 text-xs font-bold text-slate-500">Message preview</p>{requestText()}</div>}{error&&<p role="alert" className="text-sm text-red-700 mt-2">{error}</p>}<div className="flex justify-end gap-2 mt-4"><button type="button" className="btn" disabled={busy} onClick={()=>setIntent(null)}>Cancel</button><button type="button" className="btn btn-red" disabled={busy||!requestText()} onClick={()=>void proceed()}>{busy?'Sending…':'Send Request'}</button></div></>}</Dialog>}</>;
}
