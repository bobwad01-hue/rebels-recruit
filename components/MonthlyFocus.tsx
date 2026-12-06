'use client';
import {AlertCircle,CheckCircle2,Circle} from 'lucide-react';
import ContextInfo from '@/components/ContextInfo';
import {calendarMonth,isStageGoal,type PlanningStage,type MonthlyGoalProgress} from '@/lib/recruiting-planning';
type Goal={title:string;done:boolean};
export default function MonthlyFocus({goals,stage,progress,period,today,readOnly=false,name,onToggle,onSave,saved,disabled=false}:{goals:Goal[];stage:PlanningStage;progress:MonthlyGoalProgress|null;period?:string|null;today:string;readOnly?:boolean;name?:string;onToggle?:(index:number)=>void;onSave?:()=>void;saved?:string;disabled?:boolean}){
 const selectedCount=goals.filter(g=>g.done).length,month=calendarMonth(today).start;
 const carry=!!period&&period<month&&selectedCount>0;
 const priorCount=goals.filter(g=>g.done&&!isStageGoal(stage,g.title)).length;
 const monthName=new Date(month+'T12:00:00').toLocaleDateString('en-US',{month:'long'});
 const rows=goals.map((g,index)=>({g,index})).filter(({g})=>!readOnly||g.done);
 return <section className="card p-4 sm:p-6 mt-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div className="min-w-0 flex-1"><div className="rr-eyebrow">MONTHLY FOCUS</div><h2 className="text-xl sm:text-2xl font-black mt-1">{readOnly?(name?.trim().split(/\s+/)[0]||'Athlete')+"'s "+monthName+" goals":"Your "+monthName+" goals"}</h2>{!readOnly&&<p className="muted text-sm mt-1">Choose up to three priorities.</p>}</div>
   <div className="flex items-center gap-2"><ContextInfo label="How monthly goals and progress work">{readOnly?'Only the athlete can select goals. ':'Save your Game Plan to confirm selections. '}Progress uses recorded recruiting activity. Selecting a goal does not complete it. Conversations outside RLTNL, including Gmail replies, must be logged manually. Some goals cannot be measured automatically.</ContextInfo>{!readOnly&&<button type="button" disabled={disabled} className="btn btn-red !whitespace-nowrap !w-auto !shrink-0 !self-start !px-4 !py-2.5 !text-sm" onClick={onSave}>Save Game Plan</button>}</div>
  </div>
  {(carry||priorCount>0)&&<div className="mt-3 flex items-start gap-2 text-xs font-semibold text-amber-800" role="status"><AlertCircle size={15} className="shrink-0" aria-hidden="true"/><span>{carry?'Selections carried forward from '+new Date(period+'T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'})+'. ':''}{priorCount>0?(priorCount===selectedCount?'Previously selected goals: review for the current recruiting phase.':priorCount+' of '+selectedCount+' selected goals are outside the current phase’s suggested priorities. Review for the current phase.'): 'Review priorities for this month.'}</span></div>}
  {saved&&<div role="status" className="mt-3 text-sm text-red-700">{saved}</div>}
  <div className={`grid md:grid-cols-2 gap-2 mt-5 ${readOnly&&rows.length===3?"xl:grid-cols-3":""}`}>
   {rows.map(({g,index})=>{
    const selected=!!g.done,p=progress?.[g.title],reached=selected&&!!p&&p.count>=p.target,inProgress=selected&&!!p&&p.count>0&&!reached,status=reached?'Goal Reached':inProgress?'In Progress':selected&&!readOnly?'Selected':null;
    const countPrefix=p?p.count+' of '+p.target+' ':'';
    const numeric=!!p&&p.detail.startsWith(countPrefix);
    const body=<>
     {!readOnly&&(selected?<CheckCircle2 size={19} className="text-red-600 shrink-0" aria-hidden="true"/>:<Circle size={19} className="shrink-0" aria-hidden="true"/>)}
     <span className="flex flex-col flex-1 min-w-0 gap-2"><span className="font-semibold block">{g.title}</span>{status&&<span className={`self-start rounded-full px-2 py-0.5 text-[11px] font-bold ${reached?'bg-green-100 text-green-800':inProgress?'bg-blue-100 text-blue-800':'bg-slate-200 text-slate-700'}`}>{status}</span>}
      {selected&&<span className="block mt-auto">
       {numeric&&p&&<span className="block font-black text-2xl tabular-nums mb-2">{p.count}<span className="muted text-sm font-semibold"> / {p.target}</span></span>}
       {p&&<span role="progressbar" aria-label={g.title} aria-valuenow={Math.min(p.count,p.target)} aria-valuemin={0} aria-valuemax={p.target} className="block h-2 rounded-full bg-slate-200 overflow-hidden"><span className="block h-full bg-red-600 rounded-full" style={{width:Math.min(100,p.count/p.target*100)+'%'}}/></span>}
       <span className="block text-xs text-slate-600 mt-1">{p?(numeric?p.detail.slice(countPrefix.length):p.detail):progress===null?'Progress temporarily unavailable.':'Progress tracked manually.'}</span>
      </span>}
     </span>
    </>;
    const classes=`text-left rounded-xl border p-3 flex gap-3 ${selected?'bg-slate-50 border-slate-400':selectedCount>=3?'opacity-50':''}`;
    return readOnly?<div key={index} className={classes}>{body}</div>:<button key={index} type="button" disabled={disabled||(!selected&&selectedCount>=3)} aria-pressed={selected} onClick={()=>onToggle?.(index)} className={classes}>{body}</button>
   })}
   {!rows.length&&<div className="rr-empty-state md:col-span-2"><b>No monthly priorities selected.</b></div>}
  </div>
  {!readOnly&&<div className="muted text-xs mt-3">{selectedCount} of 3 priorities selected</div>}
 </section>
}
