'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {CheckCircle2,Clock3} from 'lucide-react';
import {createClient} from '@/lib/supabase-browser';
import {eventRecordedInteractions} from '@/lib/event-workspace';

export const DEBRIEF_FIELDS='id,event_id,updated_at,coaches_spoken_to,what_happened,meaningful_notes,interest_signal,interest_change,follow_up_needed,follow_up_notes';
export const EVENT_REMINDER_FIELDS='id,title,due_date,status,college_id,event_id,reminder_kind,completed_at,interaction_id,note';
const one=(v:any)=>Array.isArray(v)?v[0]:v;
const val=(v:any)=>String(v??'').trim();
const date=(v:any)=>{if(!v)return '';const d=new Date(String(v).slice(0,10)+'T12:00:00');return Number.isNaN(d.getTime())?'':d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})};
function Detail({label,value}:{label:string;value:any}){return val(value)?<div><h4 className="text-xs font-bold text-slate-600">{label}</h4><p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-800">{value}</p></div>:null}
function Status({title,label,done,embedded=false}:{title:string;label:string;done:boolean;embedded?:boolean}){return <div className={embedded?"py-1":"rounded-xl border p-3"}><div className="flex items-center gap-2 font-bold text-sm">{done?<CheckCircle2 size={17} className="text-green-700"/>:<Clock3 size={17} className="text-slate-500"/>}{title}</div><p className={`${embedded?"mt-1 pl-[25px]":"mt-1"} text-sm ${done?'text-green-700':'text-slate-600'}`}>{label}</p></div>}
export default function EventHistoricalSummary({event,athleteId,debrief,reminders=[],loaded=true,role='parent',timezone,embedded=false}:{event:any;athleteId?:string;debrief?:any;reminders?:any[];loaded?:boolean;role?:'athlete'|'parent'|'staff';timezone?:string;embedded?:boolean}){
 const [activity,setActivity]=useState<{key:string;rows:any[];error:boolean}|null>(null);
 const linked=reminders.filter(r=>r.event_id===event.id&&r.interaction_id).map(r=>String(r.interaction_id));
 const activityKey=JSON.stringify([athleteId||'',event.id,event.college_id,event.name,debrief?.updated_at,linked]);
 useEffect(()=>{let live=true;setActivity(null);if(!loaded)return;void(async()=>{
  try{
   const c=createClient(),{data:{user}}=await c.auth.getUser(),uid=athleteId||(role==='athlete'?user?.id:undefined);if(!user||!uid)throw Error('Access unavailable');
   // Session-scoped reads retain existing view_activity RLS, even for staff. No service-role reads.
   const fields='id,college_id,coach_id,type,date,date_precision,note,email_subject,email_content'+(role==='staff'?'':',college_coaches(first_name,last_name)');
   const rows:any[]=[];
   if(role==='parent'){
    // Use the same existing permission-checked activity reader as Parent Journey.
    if(linked.length||(debrief&&event.college_id)){const r=await c.rpc('get_parent_journey_details',{target_athlete_id:uid});if(r.error)throw r.error;rows.push(...(r.data||[]).map((row:any)=>({...row,college_coaches:row.coach_id?{first_name:row.coach_first_name,last_name:row.coach_last_name}:null})))}
   }else{
   if(linked.length){const r=await c.from('interactions').select(fields).eq('athlete_user_id',uid).in('id',[...new Set(linked)]);if(r.error)throw r.error;rows.push(...(r.data||[]))}
   if(debrief&&event.college_id){
    const r=await c.from('interactions').select(fields).eq('athlete_user_id',uid).eq('college_id',event.college_id).eq('type','Event Debrief').order('date',{ascending:false}).limit(100);if(r.error)throw r.error;rows.push(...(r.data||[]));
   }
   }
   let matched=eventRecordedInteractions(event,debrief,reminders,[...new Map(rows.map(r=>[r.id,r])).values()]);
   // Match the staff Journey read pattern: fetch interaction rows first, then optional coach names.
   if(role==='staff'){
    const coachIds=[...new Set(matched.map(r=>r.coach_id).filter(Boolean))];
    if(coachIds.length){const cr=await c.from('college_coaches').select('id,first_name,last_name').in('id',coachIds);const coaches=new Map((cr.data||[]).map((r:any)=>[String(r.id),r]));matched=matched.map(r=>({...r,college_coaches:coaches.get(String(r.coach_id))||null}))}
   }
   if(live)setActivity({key:activityKey,rows:matched,error:false});
  }catch{if(live)setActivity({key:activityKey,rows:[],error:true})}
 })();return()=>{live=false}},[activityKey,loaded,role]);
 const followups=reminders.filter(r=>r.reminder_kind==='event_followup'),done=followups.find(r=>r.status==='completed'),open=followups.find(r=>r.status!=='completed'),complete=!!debrief&&(debrief.follow_up_needed===false||!!done);
 const coaches=Array.isArray(debrief?.coaches_spoken_to)?debrief.coaches_spoken_to.filter(Boolean).join(', '):val(debrief?.coaches_spoken_to);
 const narrative=val(debrief?.what_happened)||val(debrief?.meaningful_notes),legacy=val(debrief?.meaningful_notes),interest=val(debrief?.interest_signal)||val(debrief?.interest_change);
 const recorded=activity?.key===activityKey?activity:null;
 const editHref='/events/'+event.id+'/prep';
 return <section className={embedded?"max-w-xl space-y-1":"rounded-xl border border-slate-200 bg-white p-4 sm:p-5"}>
  <div className="flex items-center justify-between gap-3"><h2 className={embedded?"font-black text-base":"font-black text-lg"}>Event Summary</h2>{!embedded&&loaded&&complete&&<span className="inline-flex items-center gap-1.5 text-sm font-bold text-green-700"><CheckCircle2 size={16}/>Complete</span>}</div>
  {!loaded?<p role="status" className="mt-3 text-sm text-slate-600">Event details or follow-up status unavailable.</p>:<>
   <div className={embedded?"mt-3 flex flex-wrap items-start gap-x-8 gap-y-3":"mt-3 grid gap-2 sm:grid-cols-2"}><Status embedded={embedded} title="Debrief" label={debrief?'Completed':'Not recorded'} done={!!debrief}/><Status embedded={embedded} title="Coach Follow-Up" label={!debrief?'Not yet determined':debrief.follow_up_needed===false?'Not needed':done?'Completed':debrief.follow_up_needed===true?'Outstanding':'Not recorded'} done={!!debrief&&(debrief.follow_up_needed===false||!!done)}/></div>
   <div className={embedded?"mt-5 space-y-5":"mt-4 space-y-4 divide-y divide-slate-200"}>
    {debrief?<div className="space-y-3"><h3 className="font-black text-sm">Recorded Event Details</h3><Detail label="What happened" value={narrative}/>{legacy&&legacy!==narrative&&<Detail label="Additional recorded notes" value={legacy}/>}<Detail label="Coaches spoken to" value={coaches}/><Detail label="Interest signal" value={interest?interest.charAt(0).toUpperCase()+interest.slice(1):''}/>{!narrative&&!legacy&&!coaches&&!interest&&<p className="muted text-sm">No additional debrief details recorded.</p>}</div>:<p className="muted text-sm">No debrief recorded.</p>}
    <div className={embedded?"space-y-2":"pt-4 space-y-3"}><h3 className="font-black text-sm">Coach Follow-Up Details</h3><Detail label="Recorded follow-up plan" value={debrief?.follow_up_notes}/>{followups.map(r=><div key={r.id} className={embedded?"rounded-lg bg-slate-50 p-3":"rounded-lg border p-3"}><div className={embedded?"space-y-1":"flex flex-wrap justify-between gap-2"}><span className="font-semibold text-sm">{r.title||'Event follow-up'}</span>{!embedded&&<span className="text-xs font-semibold">{r.status==='completed'?'Completed':String(r.status||'Not recorded')}</span>}</div>{embedded?<p className={'text-xs mt-1 '+(r.status==='completed'?'text-green-700':'text-slate-600')}>{r.status==='completed'?'Completed':String(r.status||'Not recorded')}{r.status==='completed'&&date(r.completed_at)?' · '+date(r.completed_at):r.status!=='completed'&&date(r.due_date)?' · Due '+date(r.due_date):''}</p>:r.status==='completed'&&date(r.completed_at)?<p className="muted text-xs mt-1">Completed {date(r.completed_at)}</p>:r.status!=='completed'&&date(r.due_date)?<p className="muted text-xs mt-1">Due {date(r.due_date)}</p>:null}<Detail label="Notes" value={r.note}/></div>)}{!debrief?.follow_up_notes&&!followups.length&&<p className="muted text-sm">No follow-up details recorded.</p>}</div>
    <div className={embedded?"space-y-2":"pt-4 space-y-3"}><h3 className="font-black text-sm">Recorded Coach Interactions</h3>{!recorded?<p className="muted text-sm" role="status">Loading recorded interactions…</p>:recorded.error?<p className="muted text-sm">Interaction details unavailable.</p>:recorded.rows.length?recorded.rows.map(r=>{const coach=one(r.college_coaches),name=[coach?.first_name,coach?.last_name].filter(Boolean).join(' ');return <div key={r.id} className={embedded?"rounded-lg bg-slate-50 p-3 space-y-2":"rounded-lg border p-3 space-y-2"}><div className={embedded?"flex flex-col items-start gap-1":"flex flex-wrap items-center justify-between gap-2"}><span className="font-bold text-sm">{r.type||'Recorded interaction'}{name?' · '+name:''}</span>{(!r.date_precision||r.date_precision==='exact')&&date(r.date)&&<span className="muted text-xs">{date(r.date)}</span>}</div><Detail label="Subject" value={r.email_subject}/><Detail label="Recorded notes" value={r.note}/><Detail label="Recorded message" value={r.email_content}/></div>}):<p className="muted text-sm">No additional event-linked interactions available in recorded history. Coach conversations recorded in the debrief appear above.</p>}</div>
   </div>
  </>}
  {role==='athlete'&&loaded&&<div className="mt-4 flex flex-wrap gap-2"><Link href={editHref+'#debrief'} className="btn">{debrief?'Review / Edit Debrief':'Add Debrief'}</Link>{debrief&&debrief.follow_up_needed&&<Link href={editHref+'#follow-up-action'} className="btn">{done?'Review Follow-Up':'Complete Follow-Up'}</Link>}</div>}
 </section>
}
// Staff event summaries load only after expansion, under the current session's RLS.
export function StaffEventSummary({event,athleteId}:{event:any;athleteId:string}){
 const [result,setResult]=useState<{key:string;debrief:any;reminders:any[];loaded:boolean}|null>(null),key=athleteId+':'+event.id;
 useEffect(()=>{let live=true;void(async()=>{try{const c=createClient(),[access,d,r]=await Promise.all([c.from('athlete_events').select('event_id').eq('athlete_user_id',athleteId).eq('event_id',event.id).maybeSingle(),c.from('event_debriefs').select(DEBRIEF_FIELDS).eq('athlete_user_id',athleteId).eq('event_id',event.id).maybeSingle(),c.from('reminders').select(EVENT_REMINDER_FIELDS).eq('athlete_user_id',athleteId).eq('event_id',event.id)]);if(live)setResult({key,debrief:d.data,reminders:r.data||[],loaded:!access.error&&!!access.data&&!d.error&&!r.error})}catch{if(live)setResult({key,debrief:null,reminders:[],loaded:false})}})();return()=>{live=false}},[key]);
 if(result?.key!==key)return <p className="muted text-sm" role="status">Loading event summary…</p>;
 return <EventHistoricalSummary event={event} athleteId={athleteId} debrief={result.debrief} reminders={result.reminders} loaded={result.loaded} role="staff"/>;
}
