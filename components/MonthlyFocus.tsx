'use client';
import {AlertCircle,CheckCircle2,Circle,Pencil,X,ArrowRight} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import ContextInfo from '@/components/ContextInfo';
import Link from 'next/link';
import {calendarMonth,isStageGoal,goalAction,type PlanningStage,type MonthlyGoalProgress} from '@/lib/recruiting-planning';
type Goal={title:string;done:boolean};
export default function MonthlyFocus({goals,stage,progress,period,today,readOnly=false,name,onToggle,onSave,saved,disabled=false,editInDialog=false}:{goals:Goal[];stage:PlanningStage;progress:MonthlyGoalProgress|null;period?:string|null;today:string;readOnly?:boolean;name?:string;onToggle?:(index:number)=>void;onSave?:(goals?:Goal[])=>void|boolean|Promise<void|boolean>;saved?:string;disabled?:boolean;editInDialog?:boolean}){
 const [editing,setEditing]=useState(false),[draft,setDraft]=useState<Goal[]>([]),[saving,setSaving]=useState(false),[dialogError,setDialogError]=useState('');
 const dialogRef=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const dialog=dialogRef.current;if(editing&&dialog&&!dialog.open)dialog.showModal()},[editing]);
 function openEditor(){setDraft(goals.map(g=>({...g})));setDialogError('');setEditing(true)}
 function closeEditor(){if(saving)return;dialogRef.current?.close();setEditing(false);setDialogError('')}
 async function saveEditor(){if(saving||disabled||draft.filter(g=>g.done).length>3)return;setSaving(true);setDialogError('');try{const ok=await onSave?.(draft);if(ok===false){setDialogError('Could not save your goals. Try again.');return}dialogRef.current?.close();setEditing(false)}catch{setDialogError('Could not save your goals. Try again.')}finally{setSaving(false)}}
 const selectedCount=goals.filter(g=>g.done).length,month=calendarMonth(today).start;
 const carry=!!period&&period<month&&selectedCount>0;
 const priorCount=goals.filter(g=>g.done&&!isStageGoal(stage,g.title)).length;
 const monthName=new Date(month+'T12:00:00').toLocaleDateString('en-US',{month:'long'});
 const rows=goals.map((g,index)=>({g,index})).filter(({g})=>(!readOnly&&!editInDialog)||g.done);
 return <section className="card p-4 sm:p-6 mt-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div className="min-w-0 flex-1"><div className="rr-eyebrow">MONTHLY FOCUS</div><h2 className="text-xl sm:text-2xl font-black mt-1">{readOnly?(name?.trim().split(/\s+/)[0]||'Athlete')+"'s "+monthName+" goals":"Your "+monthName+" goals"}</h2>{!readOnly&&<p className="muted text-sm mt-1">{editInDialog?'Track your selected recruiting priorities for this month.':'Choose up to three priorities.'}</p>}</div>
   <div className="flex items-center gap-2"><ContextInfo label="How monthly goals and progress work">{readOnly?'Only the athlete can select goals. ':editInDialog?'Use Edit Goals to review and save your selections. ':'Save your Game Plan to confirm selections. '}Progress uses recorded recruiting activity. Selecting a goal does not complete it. Conversations outside RLTNL, including Gmail replies, must be logged manually. Some goals cannot be measured automatically.</ContextInfo>{!readOnly&&<button type="button" disabled={disabled} className={editInDialog?'btn':'btn btn-red !whitespace-nowrap !w-auto !shrink-0 !self-start !px-4 !py-2.5 !text-sm'} onClick={()=>editInDialog?openEditor():void onSave?.()}>{editInDialog?<><Pencil size={15}/> Edit Goals</>:'Save Game Plan'}</button>}</div>
  </div>
  {(carry||priorCount>0)&&<div className="mt-3 flex items-start gap-2 text-xs font-semibold text-amber-800" role="status"><AlertCircle size={15} className="shrink-0" aria-hidden="true"/><span>{readOnly?(carry?'Goals carried forward from '+new Date(period+'T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'})+'. ':'')+(priorCount>0?'Review for the current recruiting phase.':'Review this month’s priorities.'):<>{carry?'Selections carried forward from '+new Date(period+'T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'})+'. ':''}{priorCount>0?(priorCount===selectedCount?'Previously selected goals: review for the current recruiting phase.':priorCount+' of '+selectedCount+' selected goals are outside the current phase’s suggested priorities. Review for the current phase.'): 'Review priorities for this month.'}</>}</span></div>}
  {saved&&<div role="status" className="mt-3 text-sm text-red-700">{saved}</div>}
  <div className={`grid md:grid-cols-2 gap-2 mt-5 ${(readOnly||editInDialog)&&rows.length===3?"xl:grid-cols-3":""}`}>
   {rows.map(({g,index})=>{
    const selected=!!g.done,p=progress?.[g.title],reached=selected&&!!p&&p.count>=p.target,inProgress=selected&&!!p&&p.count>0&&!reached,status=reached?'Goal Reached':inProgress?'In Progress':selected&&!readOnly&&!editInDialog?'Selected':null;
    const countPrefix=p?p.count+' of '+p.target+' ':'';
    const numeric=!!p&&p.detail.startsWith(countPrefix),action=editInDialog&&!readOnly&&!disabled?goalAction(g.title):null;
    const body=<>
     {!readOnly&&!editInDialog&&(selected?<CheckCircle2 size={19} className="text-red-600 shrink-0" aria-hidden="true"/>:<Circle size={19} className="shrink-0" aria-hidden="true"/>)}
     <span className="flex flex-col flex-1 min-w-0 gap-2"><span className="font-semibold block">{g.title}</span>{status&&<span className={`self-start rounded-full px-2 py-0.5 text-[11px] font-bold ${reached?'bg-green-100 text-green-800':inProgress?'bg-blue-100 text-blue-800':'bg-slate-200 text-slate-700'}`}>{status}</span>}
      {selected&&<span className="block mt-auto">
       {numeric&&p&&<span className={"block font-black tabular-nums mb-2 "+(editInDialog?"text-3xl":"text-2xl")}>{p.count}<span className="muted text-sm font-semibold"> / {p.target}</span></span>}
       {p&&<span role="progressbar" aria-label={g.title} aria-valuenow={Math.min(p.count,p.target)} aria-valuemin={0} aria-valuemax={p.target} className="block h-2 rounded-full bg-slate-200 overflow-hidden"><span className="block h-full bg-red-600 rounded-full" style={{width:Math.min(100,p.count/p.target*100)+'%'}}/></span>}
       <span className="block text-xs text-slate-600 mt-1">{p?(numeric?p.detail.slice(countPrefix.length):p.detail):progress===null?'Progress temporarily unavailable.':'Review this goal manually; no automatic completion metric.'}</span>
      </span>}
     </span>
    </>;
    const classes=`text-left rounded-xl border ${editInDialog?'p-4 flex flex-col':'p-3 flex'} gap-3 ${selected?'bg-slate-50 border-slate-400':selectedCount>=3?'opacity-50':''}`;
    return readOnly||editInDialog?<div key={index} className={classes}>{body}{action&&<Link href={action.href} className="mt-auto pt-2 border-t text-xs font-bold text-red-700 hover:underline flex items-center justify-end gap-1">{action.label} <ArrowRight size={13}/></Link>}</div>:<button key={index} type="button" disabled={disabled||(!selected&&selectedCount>=3)} aria-pressed={selected} onClick={()=>onToggle?.(index)} className={classes}>{body}</button>
   })}
   {!rows.length&&<div className="rr-empty-state md:col-span-2"><b>No monthly priorities selected.</b>{editInDialog&&!disabled&&<p className="text-sm muted mt-1">Choose up to three goals to focus your recruiting this month.</p>}</div>}
  </div>
  {!readOnly&&<div className="muted text-xs mt-3">{selectedCount} of 3 priorities selected</div>}
  {editInDialog&&editing&&!readOnly&&<dialog ref={dialogRef} aria-labelledby="monthly-goals-editor-title" aria-modal="true" onCancel={e=>{e.preventDefault();closeEditor()}} className="w-[calc(100%_-_2rem)] max-w-xl max-h-[90dvh] rounded-2xl border bg-white p-0 shadow-xl backdrop:bg-slate-950/50"><div className="p-4 sm:p-6"><div className="flex items-start justify-between gap-3"><div><h2 id="monthly-goals-editor-title" className="text-xl font-black">Edit {monthName} Goals</h2><p className="muted text-sm mt-1">Choose up to three priorities for your current recruiting phase.</p></div><button type="button" className="btn" aria-label="Close goal editor" disabled={saving} onClick={closeEditor}><X size={17}/></button></div><div className="mt-4 space-y-2">{draft.map((g,index)=><label key={g.title} className={'flex items-center gap-3 rounded-xl border p-3 text-sm '+(g.done?'border-red-300 bg-red-50':'')}><input type="checkbox" checked={g.done} disabled={saving||(!g.done&&draft.filter(x=>x.done).length>=3)} onChange={e=>setDraft(prev=>prev.map((x,i)=>i===index?{...x,done:e.target.checked}:x))}/><span className="flex-1 font-semibold">{g.title}{!isStageGoal(stage,g.title)&&<span className="block text-xs font-normal text-slate-500">Previously selected priority</span>}</span></label>)}</div><p className="muted text-xs mt-3">{draft.filter(g=>g.done).length} of 3 priorities selected</p>{dialogError&&<p role="alert" className="mt-2 text-sm text-red-700">{dialogError}</p>}<div className="flex justify-end gap-2 mt-4"><button type="button" className="btn" disabled={saving} onClick={closeEditor}>Cancel</button><button type="button" className="btn btn-red" disabled={saving||disabled} onClick={()=>void saveEditor()}>{saving?'Saving…':'Save Goals'}</button></div></div></dialog>}
 </section>
}
