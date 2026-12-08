'use client';
import {useState,useRef,useEffect,type ReactNode} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {createClient} from '@/lib/supabase-browser';
import {Ellipsis,MessageSquare,ShieldCheck,X,CalendarDays,BookOpen,HandCoins,Lightbulb} from 'lucide-react';
type School={id:string;name:string;offer:boolean};
type Intent='guidance'|'school'|'offer'|'checkin';
const labels:Record<Intent,string>={guidance:'Request Recruiting Guidance',school:'Request School Feedback',offer:'Request Offer Feedback',checkin:'Request a Recruiting Check-In'};
function Dialog({title,children,onClose}:{title:string;children:ReactNode;onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{ref.current?.showModal()},[]);
 return <dialog ref={ref} onCancel={e=>{e.preventDefault();onClose()}} aria-label={title} className="rr-support-dialog w-[calc(100%_-_2rem)] max-w-lg overflow-auto rounded-2xl border bg-white p-5 shadow-xl backdrop:bg-slate-950/50"><div className="flex items-center justify-between gap-3 mb-4"><h2 className="text-lg font-black break-words">{title}</h2><button type="button" className="btn !p-2" aria-label="Close" onClick={onClose}><X size={17}/></button></div>{children}</dialog>;
}
export function AccessModal({name,email,children}:{name:string;email?:string|null;children:ReactNode}){
 const [open,setOpen]=useState(false);
 return <><button type="button" className="btn !text-xs" onClick={()=>setOpen(true)}><ShieldCheck size={15}/>View Access</button>{open&&<Dialog title={name+' · Access'} onClose={()=>setOpen(false)}>{email&&<p className="text-sm text-slate-600 break-all mb-4">{email}</p>}<div className="space-y-2 text-sm text-slate-600">{children}</div><div className="flex justify-end mt-4"><button className="btn" onClick={()=>setOpen(false)}>Close</button></div></Dialog>}</>;
}
export function MemberControls({actor,recipient,name,email,kind,schools,access,revoke}:{actor:string;recipient:string;name:string;email?:string|null;kind:'family'|'advisor';schools:School[];access:ReactNode;revoke:ReactNode}){
 const router=useRouter(),menu=useRef<HTMLDetailsElement>(null);
 const [intent,setIntent]=useState<Intent|null>(null),[school,setSchool]=useState(''),[note,setNote]=useState(''),[when,setWhen]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);const lock=useRef(false);
 function open(i:Intent){menu.current?.removeAttribute('open');setIntent(i);setSchool('');setNote('');setWhen('');setError('')}
 function requestText(){if(!intent)return '';const selected=schools.find(s=>s.id===school);if((intent==='school'||intent==='offer')&&!selected)return '';if(intent==='offer'&&!selected?.offer)return '';
  const initial=intent==='guidance'?'Could we review my recruiting progress and what I should focus on next?':intent==='school'?'Could you share your feedback on '+selected?.name+' and what my next steps should be?':intent==='offer'?'Could we discuss my offer from '+selected?.name+' and what I should consider before making a decision?':'Could we schedule a recruiting check-in?'+(when?' My suggested time is '+new Date(when).toLocaleString('en-US',{dateStyle:'long',timeStyle:'short'})+' ('+Intl.DateTimeFormat().resolvedOptions().timeZone+'). Please let me know if that works for you.':' What time works for you?');
  return initial+(note.trim()?'\n\n'+note.trim():'');
 }
 async function proceed(){
  const body=requestText();if(!body||lock.current)return;
  lock.current=true;setBusy(true);setError('');
  try{
   const db=createClient();const {data:{user},error:authError}=await db.auth.getUser();
   if(authError||user?.id!==actor)throw Error('Please sign in again.');
   const {data:conversationId,error:conversationError}=await db.rpc('start_advisor_conversation',{target_user_ids:[recipient],conversation_type_in:'direct',conversation_subject:null});
   if(conversationError||!conversationId)throw Error('This member is not currently available for messaging.');
   const {error:sendError}=await db.from('advisor_messages').insert({conversation_id:conversationId,sender_user_id:actor,body});
   if(sendError)throw Error('Request could not be sent. Your proposed time and notes are retained.');
   setIntent(null);router.push('/messages?conversation='+encodeURIComponent(conversationId));
  }catch(e){setError(e instanceof Error?e.message:'Request could not be sent. Please try again.')}
  finally{lock.current=false;setBusy(false)}
 }
 const choices=intent==='offer'?schools.filter(s=>s.offer):schools;
 return <><div className="flex flex-wrap items-center gap-2 border-t pt-3"><Link href={'/messages?to='+encodeURIComponent(recipient)} className="btn !text-xs"><MessageSquare size={15}/>Message</Link><AccessModal name={name} email={email}>{access}</AccessModal><details ref={menu} data-action-menu className="rr-support-member-menu relative ml-auto"><summary className="btn !p-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden" aria-label={'More actions for '+name}><Ellipsis size={17}/></summary><div className="absolute right-0 top-full mt-1 z-30 w-64 rounded-xl border bg-white p-2 shadow-lg space-y-1">{(['guidance','school','offer','checkin'] as Intent[]).map(i=><button key={i} type="button" onClick={()=>open(i)} className="w-full text-left rounded-lg px-3 py-2 text-sm font-semibold hover:bg-slate-50 flex gap-2 items-center">{i==='guidance'?<Lightbulb size={15}/>:i==='school'?<BookOpen size={15}/>:i==='offer'?<HandCoins size={15}/>:<CalendarDays size={15}/>} {labels[i]}</button>)}<div className="border-t pt-2">{revoke}</div></div></details></div>
 {intent&&<Dialog title={labels[intent]} onClose={()=>{if(!busy)setIntent(null)}}><p className="text-sm text-slate-600 mb-3">To: {name}</p>{(intent==='school'||intent==='offer')&&<label className="block text-sm font-semibold">School<select className="input w-full mt-1" value={school} onChange={e=>setSchool(e.target.value)}><option value="">Choose a school</option>{choices.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>{!choices.length&&<p className="text-xs text-slate-500 mt-1">{intent==='offer'?'Record an offer in My Offers first.':'Add a school to Connections first.'}</p>}</label>}{intent==='checkin'&&<label className="block text-sm font-semibold">Proposed date and time (optional)<input type="datetime-local" className="input w-full mt-1" value={when} onChange={e=>setWhen(e.target.value)}/><p className="text-xs text-slate-500 mt-1">This is a scheduling request, not a confirmed calendar event.</p></label>}<label className="block text-sm font-semibold mt-3">Additional context (optional)<textarea className="input w-full mt-1" rows={3} maxLength={1000} value={note} onChange={e=>setNote(e.target.value)}/></label><p className="text-xs text-slate-500 mt-3">{intent==='offer'?'No private offer documents or amounts will be attached. Only include information you choose to share.':'Review your request below before sending.'}</p>{requestText()&&<div className="mt-3 rounded-lg border bg-slate-50 p-3 text-sm whitespace-pre-wrap"><p className="mb-1 text-xs font-bold text-slate-500">Message preview</p>{requestText()}</div>}{error&&<p role="alert" className="text-sm text-red-700 mt-2">{error}</p>}<div className="flex justify-end gap-2 mt-4"><button className="btn" disabled={busy} onClick={()=>setIntent(null)}>Cancel</button><button className="btn btn-red" disabled={busy||!requestText()} onClick={()=>void proceed()}>{busy?'Sending…':'Send Request'}</button></div></Dialog>}</>;
}
