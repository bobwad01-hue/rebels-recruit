'use client';
import {useEffect,useState} from 'react';
import {FileText,Plus,Trash2} from 'lucide-react';
import {createClient} from '@/lib/supabase-browser';
import {listEmailDrafts,migrateLegacyEmailDraft,removeEmailDraft,type EmailDraft} from '@/lib/email-drafts';
export default function EmailDraftsPanel({activeId,onResume,onNew,onDeleteActive,busy=false}:{activeId:string;onResume:(id:string)=>void;onNew:()=>void;onDeleteActive:()=>void;busy?:boolean}){
 const [userId,setUserId]=useState(''),[drafts,setDrafts]=useState<EmailDraft[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  let active=true;
  const load=async()=>{try{
   const {data:{user},error:authError}=await createClient().auth.getUser();
   if(authError||!user)throw Error('Sign in to view your saved drafts.');
   if(!active)return;setUserId(user.id);
   migrateLegacyEmailDraft(window.localStorage,user.id);
   setDrafts(listEmailDrafts(window.localStorage,user.id));setError('');
  }catch(e){if(active)setError(e instanceof Error?e.message:'Saved drafts are unavailable.')}finally{if(active)setLoading(false)}};
  void load();
  const changed=(e:StorageEvent)=>{if(e.key===null||e.key.startsWith('rltnl:email-drafts:'))void load()};
  window.addEventListener('storage',changed);
  return()=>{active=false;window.removeEventListener('storage',changed)};
 },[]);
 function discard(d:EmailDraft){
  if(busy||!userId||!window.confirm('Delete this email draft? This cannot be undone.'))return;
  try{removeEmailDraft(window.localStorage,userId,d.id);setDrafts(listEmailDrafts(window.localStorage,userId));setError('');if(d.id===activeId)onDeleteActive()}
  catch{setError('Could not delete the draft. Please try again.')}
 }
 return <section className="card p-4 sm:p-5">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 className="flex items-center gap-2 text-base font-black text-slate-900"><FileText size={18}/>Saved Drafts {!loading&&!error&&<span className="text-xs font-semibold text-slate-500">({drafts.length})</span>}</h2><p className="mt-1 text-sm text-slate-600">Continue an unfinished recruiting email or start a new one.</p></div>
   <button className="btn btn-red" type="button" disabled={busy} onClick={onNew}><Plus size={16}/>New Email</button>
  </div>
  <p className="mt-3 text-xs text-slate-500">Drafts are saved in this browser for your account. Attachments are not saved; reattach them when you resume.</p>
  {error&&<p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {loading?<p className="mt-5 text-sm text-slate-500">Loading drafts...</p>:!error&&!drafts.length?<div className="mt-4 rounded-lg border border-dashed p-7 text-center text-sm text-slate-500">No saved drafts yet. Unfinished emails will appear here automatically.</div>:<div className="mt-4 divide-y rounded-lg border">
   {drafts.map(d=><div key={d.id} className="flex flex-wrap items-center gap-3 p-3">
    <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-900">{d.subjectTouched&&d.subject?.trim()?d.subject:d.templateId&&d.templateId!=='custom'&&d.subject?.trim()?d.subject:'Untitled email'}</p><p className="truncate text-xs text-slate-600 mt-1">To: {d.choice?.label||d.emailAddress||'No recipient selected'}</p><p className="truncate text-xs text-slate-500 mt-1">{String(d.body||'').replace(/\s+/g,' ').trim().slice(0,150)||'No message yet'}</p><p className="mt-1 text-xs text-slate-500">{new Date(d.updatedAt).toLocaleString()}</p></div>
    <button type="button" className="btn" disabled={busy} onClick={()=>onResume(d.id)}>Continue Draft</button><button type="button" className="btn" disabled={busy} onClick={()=>discard(d)} aria-label="Delete draft"><Trash2 size={15}/>Delete</button>
   </div>)}
  </div>}
 </section>;
}
