'use client';
import {useEffect,useId,useRef} from 'react';
import {CheckCircle2,X,XCircle} from 'lucide-react';
import {fitPresentation,fitMatchSummary,type FitResult} from '@/lib/college-fit';

export default function SchoolFitDetailsModal({schoolName,fitInfo,onClose}:{schoolName:string;fitInfo:FitResult;onClose:()=>void}){
 const titleId=useId();
 const dialogRef=useRef<HTMLDialogElement>(null);
 const closeRef=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  const dialog=dialogRef.current;if(!dialog)return;
  const trigger=document.activeElement instanceof HTMLElement?document.activeElement:null;
  dialog.showModal();
  closeRef.current?.focus();
  return()=>{dialog.close();if(trigger?.isConnected)trigger.focus()};
 },[]);
 return <dialog ref={dialogRef} aria-labelledby={titleId} aria-modal="true" onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===e.currentTarget)onClose()}} className="m-auto w-[calc(100%_-_2rem)] max-w-xl max-h-[85dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/55">
  <div className="p-5 sm:p-6">
   <div className="flex items-start justify-between gap-3">
    <div><p className="text-xs font-black uppercase tracking-wide text-red-600">School Fit</p><h3 id={titleId} className="mt-1 text-lg font-black">{schoolName}</h3></div>
    <button ref={closeRef} type="button" aria-label="Close match details" onClick={onClose} className="shrink-0 rounded-lg border p-2 text-slate-600 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-600"><X size={18}/></button>
   </div>
   <p className={"mt-4 text-xl font-black "+fitPresentation(fitInfo).tone}>{fitPresentation(fitInfo).label}</p>{fitMatchSummary(fitInfo)&&<p className="mt-1 text-sm font-semibold text-slate-600">{fitMatchSummary(fitInfo)}</p>}
   {fitInfo.requested>0&&!fitMatchSummary(fitInfo)&&<p className="mt-1 text-sm text-slate-600">{fitInfo.pending?"Checking available school information.":fitInfo.evaluated===0?"Not enough school information to calculate a match.":fitInfo.evaluated<fitInfo.requested?"Based on available school information.":"Based on all your selected preferences."}</p>}
   {fitInfo.requested>0&&<div className="mt-3"><div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden" aria-hidden="true"><div className="h-full rounded-full bg-slate-400" style={{width:Math.max(0,Math.min(100,fitInfo.coverage*100))+'%'}}/></div><p className="mt-1 text-sm font-semibold">{fitInfo.evaluated} of {fitInfo.requested} preferences evaluated</p></div>}{fitInfo.factors.length>0&&<><h4 className="mt-5 text-sm font-black">How this school fits your preferences</h4>
   <ul className="mt-3 divide-y rounded-xl border border-slate-200">
    {[...fitInfo.factors].sort((a,b)=>b.weight-a.weight).map(f=><li key={f.key} className="flex items-start gap-3 px-3 py-2.5">
     {f.matched?<CheckCircle2 size={19} className="mt-0.5 shrink-0 text-green-600" aria-label="Matches preference"/>:<XCircle size={19} className="mt-0.5 shrink-0 text-red-600" aria-label="Does not match preference"/>}
     <div className="min-w-0"><div className="text-sm font-bold">{f.label}</div><div className="mt-0.5 text-sm leading-relaxed text-slate-600">{f.detail}</div></div>
    </li>)}
   </ul></>}
   {fitInfo.unavailable.length>0&&<div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600"><b>Still to learn</b><p className="mt-1">{fitInfo.unavailable.join(", ")}</p></div>}
   {fitInfo.requested===0&&<p className="mt-4 text-sm text-slate-600">Set up School Fit for a personalized match.</p>}
   <p className="mt-4 text-xs text-slate-500">Matches use your weighted preferences. Missing data is not scored. School Fit does not predict recruiting interest or offers.</p>
  </div>
 </dialog>
}
