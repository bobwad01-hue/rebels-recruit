'use client';
import {useState} from 'react';
import {CalendarDays} from 'lucide-react';
import {createClient} from '@/lib/supabase-browser';
import {refreshAlerts} from '@/lib/alerts-center';
export default function CheckInRequest({row,userId,readOnly=false}:{row:any;userId:string;readOnly?:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[suggest,setSuggest]=useState(false),[time,setTime]=useState('');
 if(!row)return null;
 const pending=row.status==='pending',confirmed=row.status==='confirmed',canRespond=pending&&row.proposer_id!==userId;
 async function act(action:string){if(busy)return;setBusy(true);setError('');try{
 const c=createClient();const start=action==='reschedule'?new Date(time):null;if(start&&(!Number.isFinite(start.getTime())||start.getTime()<=Date.now()))throw Error('Choose a future date and time.');
 const r=await c.rpc('respond_recruiting_checkin',{p_id:row.id,p_expected:row.updated_at,p_action:action,p_start:start?.toISOString()||null});if(r.error)throw Error(r.error.message);
 setSuggest(false);window.dispatchEvent(new Event('rr:appointment-changed'));window.dispatchEvent(new Event(refreshAlerts));
 }catch(e){setError(e instanceof Error?e.message:'Request could not be updated.')}finally{setBusy(false)}}
 return <div className="mt-3 rounded-xl border bg-white p-3 text-slate-900 space-y-2"><div className="flex items-center gap-2"><CalendarDays size={18}/><b className="text-sm flex-1">Recruiting Check-In</b><span className="pill capitalize">{row.status}</span></div><p className="text-sm font-semibold">{row.starts_at?new Date(row.starts_at).toLocaleString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}):'Time to be agreed'}</p><p className="text-xs text-slate-500">{confirmed?'On both participants’ calendars · '+row.duration_minutes+' min':pending?'Awaiting agreement':'Request closed'}</p>{!readOnly&&(pending||confirmed)&&<div className="flex flex-wrap gap-2">{canRespond&&row.starts_at&&new Date(row.starts_at).getTime()>Date.now()&&<button type="button" disabled={busy} className="btn btn-red !text-xs" onClick={()=>void act('accept')}>Accept</button>}{canRespond&&<button type="button" disabled={busy} className="btn !text-xs" onClick={()=>void act('decline')}>Decline</button>}<button type="button" disabled={busy} className="btn !text-xs" onClick={()=>setSuggest(v=>!v)}>Suggest New Time</button><button type="button" disabled={busy} className="btn !text-xs" onClick={()=>void act('cancel')}>Cancel Request</button></div>}{suggest&&<div className="flex flex-wrap gap-2"><input aria-label="New proposed date and time" type="datetime-local" className="input" value={time} onChange={e=>setTime(e.target.value)}/><button type="button" className="btn btn-red" disabled={busy||!time} onClick={()=>void act('reschedule')}>Send New Time</button></div>}{error&&<p role="alert" className="text-xs text-red-700">{error}</p>}</div>
}
