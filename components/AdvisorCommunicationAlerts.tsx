'use client';

import { useRouter } from 'next/navigation';
import { Bell, ArrowRight, CheckCheck, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase-browser';
import {loadAdvisorAlerts,markAdvisorAlertsRead,type AdvisorAlert} from '@/lib/advisor-alerts';

const refreshEvent='rltnl-advisor-alerts-changed';
const communications='/advisors/communications';

export default function AdvisorCommunicationAlerts({ compact = false }: { compact?: boolean }) {
  const [alerts,setAlerts]=useState<AdvisorAlert[]>([]);
  const [open,setOpen]=useState(false);
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const ref=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const mounted=useRef(false);
  const writing=useRef(false);
  const generation=useRef(0);
  const router=useRouter();
  const count=alerts.length;
  const load=useCallback(async()=>{
    if(writing.current)return;
    const request=++generation.current;
    try{
      const db=createClient();
      const {data:{user},error:authError}=await db.auth.getUser();
      if(authError||!user)throw Error('Sign in required.');
      const rows=await loadAdvisorAlerts(db,user.id);
      if(mounted.current&&request===generation.current){
        setAlerts(rows);setReady(true);setError('');
      }
    }catch{
      if(mounted.current&&request===generation.current){
        // Fail closed rather than continue displaying a potentially revoked athlete.
        setAlerts([]);setReady(false);setError('Recruiting alerts could not be loaded. Try again.');
      }
    }
  },[]);
  useEffect(()=>{
    mounted.current=true;
    void load();
    const refresh=()=>{void load()};
    const timer=window.setInterval(()=>{if(document.visibilityState==='visible')refresh()},60000);
    window.addEventListener('focus',refresh);
    window.addEventListener(refreshEvent,refresh);
    return ()=>{mounted.current=false;generation.current++;window.clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener(refreshEvent,refresh)};
  },[load]);
  useEffect(()=>{
    if(!open)return;
    const close=(event:PointerEvent)=>{if(ref.current&&!ref.current.contains(event.target as Node))setOpen(false)};
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){setOpen(false);trigger.current?.focus()}};
    document.addEventListener('pointerdown',close);
    document.addEventListener('keydown',escape);
    return ()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',escape)};
  },[open]);

  async function clear(ids:string[],href?:string){
    if(writing.current||!ready)return;
    writing.current=true;generation.current++;setBusy(true);setError('');
    let success=false;
    try{
      const db=createClient();
      const {data:{user},error:authError}=await db.auth.getUser();
      if(authError||!user)throw Error('Sign in required.');
      await markAdvisorAlertsRead(db,user.id,ids);
      const remaining=await loadAdvisorAlerts(db,user.id);
      // Do not report success if a write was silently rejected by row security.
      if(remaining.some(row=>ids.includes(row.id)))throw Error('Some alerts could not be marked read.');
      if(mounted.current){setAlerts(remaining);setReady(true)}
      success=true;
    }catch{
      if(mounted.current)setError('Could not clear all selected alerts. Please try again.');
    }finally{
      writing.current=false;
      if(mounted.current)setBusy(false);
      if(success)window.dispatchEvent(new Event(refreshEvent));
    }
    if(success&&href){setOpen(false);router.push(href)}
  }

  return <div className={'relative '+(compact?'':'mb-2')} ref={ref}>
    <button ref={trigger} type="button" onClick={()=>{setOpen(v=>!v);void load()}} aria-expanded={open} aria-label={ready?count+' unread Advisor communication alerts':'Recruiting alerts'} className={'relative inline-flex items-center gap-2 rounded-xl border bg-white font-bold text-slate-900 hover:bg-slate-50 '+(compact?'h-11 w-11 justify-center':'w-full px-3 py-2.5 text-xs')}>
      <Bell size={18}/>{ready&&count>0&&<span className={compact?'absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] text-white':'rounded-full bg-red-600 px-2 py-0.5 text-[10px] text-white'}>{count>99?'99+':count}</span>}{!compact&&<span>Recruiting alerts</span>}
    </button>
    {open&&<div className={'absolute z-50 w-[min(340px,calc(100vw-28px))] rounded-2xl border bg-white p-3 shadow-xl '+(compact?'right-0 top-full mt-2':'left-0 top-full mt-2')}>
      <div className="flex items-center justify-between gap-2 px-1 pb-2">
        <h2 className="text-sm font-black">Recruiting alerts</h2>
        <button type="button" disabled={busy||!ready} onClick={()=>void clear(alerts.map(a=>a.id),communications)} className="text-xs font-bold text-red-700 disabled:opacity-50">View all <ArrowRight size={12} className="inline"/></button>
      </div>
      {ready&&count>0&&<div className="flex justify-end border-b pb-2"><button type="button" disabled={busy} onClick={()=>void clear(alerts.map(a=>a.id))} className="inline-flex items-center gap-1 rounded-md px-1 py-1 text-xs font-semibold text-slate-600 hover:text-red-700 disabled:opacity-50"><CheckCheck size={15}/> Mark all as read</button></div>}
      {error&&<div role="alert" className="px-1 py-2 text-xs text-red-700">{error} <button type="button" disabled={busy} onClick={()=>void load()} className="font-bold underline">Refresh</button></div>}
      <div aria-live="polite" className="max-h-80 divide-y overflow-y-auto">
        {!ready&&!error&&<p className="px-1 py-4 text-xs text-slate-500">Loading alerts…</p>}
        {ready&&count===0&&<div className="flex items-center gap-2 px-1 py-4 text-sm text-slate-600"><CheckCheck size={18} className="text-emerald-700"/> You're all caught up.</div>}
        {alerts.map(alert=><div key={alert.id} className="flex items-start gap-1 py-2">
          <button type="button" disabled={busy} onClick={()=>void clear([alert.id],alert.url?.startsWith(communications)?alert.url:communications)} className="min-w-0 flex-1 rounded-lg p-1 text-left hover:bg-slate-50 disabled:opacity-60">
            <div className="text-xs font-black text-slate-950">{alert.title}</div><p className="mt-1 text-xs leading-5 text-slate-600">{alert.body}</p>
          </button>
          <button type="button" disabled={busy} aria-label={'Mark as read: '+alert.title+' '+(alert.body||'')} title="Mark as read" onClick={()=>void clear([alert.id])} className="shrink-0 rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"><X size={15}/></button>
        </div>)}
      </div>
    </div>}
  </div>;
}
