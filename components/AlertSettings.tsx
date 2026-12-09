'use client';
import {useEffect,useRef,useState} from 'react';
import {Settings,Smartphone,X} from 'lucide-react';
import Link from 'next/link';
import {createClient} from '@/lib/supabase-browser';
import {categoriesFor,categoryLabels,preferenceFields,phoneEnabled,inAppEnabled,legacyPhoneKeys,refreshAlerts,type AlertRole,type AlertCategory} from '@/lib/alerts-center';
export default function AlertSettings({role,onClose,platformOnly=false}:{role:AlertRole;onClose:()=>void;platformOnly?:boolean}){
 const dialog=useRef<HTMLDialogElement>(null),saving=useRef(false);
 const [prefs,setPrefs]=useState<any>(null),[uid,setUid]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const categories=categoriesFor(role).filter(c=>c!=='general'&&(!platformOnly||c==='messages'||c==='support'));
 const staff=!platformOnly&&(role==='advisor'||role==='admin');
 useEffect(()=>{const el=dialog.current;el?.showModal();let active=true;(async()=>{try{const db=createClient();const {data:{user},error}=await db.auth.getUser();if(error||!user)throw Error();const r=await db.from('notification_preferences').select(preferenceFields).eq('user_id',user.id).maybeSingle();if(r.error)throw r.error;if(active){setUid(user.id);setPrefs(r.data||{})}}catch{if(active)setError('Preferences could not be loaded. Close and try again.')}})();return()=>{active=false;el?.close()}},[]);
 function change(c:AlertCategory,channel:'in_app'|'phone',value:boolean){
  setPrefs((old:any)=>{const field=channel==='in_app'?'in_app_preferences':'phone_preferences';const key=channel==='phone'?legacyPhoneKeys[c]:undefined;return key?{...old,[key]:value}:{...old,[field]:{...old[field],[c]:value}}});
 }
 async function save(){
  if(!uid||!prefs||saving.current)return;
  saving.current=true;setBusy(true);setError('');
  try{const db=createClient();const {data:{user}}=await db.auth.getUser();if(user?.id!==uid)throw Error();
   const payload:any={user_id:uid,updated_at:new Date().toISOString(),in_app_preferences:prefs.in_app_preferences||{},phone_preferences:prefs.phone_preferences||{}};
   for(const c of categories){const k=legacyPhoneKeys[c];if(k)payload[k]=phoneEnabled(prefs,c)}
   if(staff){payload.advisor_coach_reply_alerts=prefs.advisor_coach_reply_alerts!==false;payload.advisor_email_sent_alerts=prefs.advisor_email_sent_alerts===true;payload.advisor_daily_digest=prefs.advisor_daily_digest===true;}
   const r=await db.from('notification_preferences').upsert(payload,{onConflict:'user_id'}).select('user_id').single();if(r.error||r.data?.user_id!==uid)throw Error();
   window.dispatchEvent(new Event(refreshAlerts));window.dispatchEvent(new Event('rltnl-advisor-alerts-changed'));onClose();
  }catch{setError('Preferences could not be saved. Your changes have not been confirmed.')}finally{saving.current=false;setBusy(false)}
 }
 return <dialog ref={dialog} aria-labelledby="alert-settings-title" onCancel={e=>{e.preventDefault();if(!busy)onClose()}} onClick={e=>{if(e.target===e.currentTarget&&!busy)onClose()}} className="m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-auto rounded-2xl border bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/55">
 <div className="flex items-center justify-between gap-2 border-b p-5"><h2 id="alert-settings-title" className="flex items-center gap-2 text-lg font-black"><Settings size={20}/>Notification Settings</h2><button type="button" className="btn" aria-label="Close notification settings" disabled={busy} onClick={onClose}><X size={18}/></button></div>
 <div className="p-5 space-y-4"><p className="text-sm text-slate-600">Choose how you receive recruiting notifications. Your recruiting records and tasks are not affected.</p>
 {!prefs&&!error&&<p role="status" className="text-sm">Loading preferences…</p>}
 {prefs&&<><div className="grid grid-cols-[minmax(0,1fr)_56px_56px] gap-2 items-center text-xs font-bold"><span>Notification type</span><span className="text-center">In-app</span><span className="text-center">Phone</span></div>
 {categories.map(c=><div key={c} className="grid grid-cols-[minmax(0,1fr)_56px_56px] items-center gap-2 border-t pt-3"><span className="text-sm font-semibold">{c==='access'&&role==='parent'?'Athlete access updates':categoryLabels[c]}</span><input aria-label={categoryLabels[c]+' in-app'} className="mx-auto h-4 w-4 accent-red-600" type="checkbox" disabled={busy} checked={inAppEnabled(prefs,c)} onChange={e=>change(c,'in_app',e.target.checked)}/><input aria-label={categoryLabels[c]+' phone'} className="mx-auto h-4 w-4 accent-red-600" type="checkbox" disabled={busy} checked={phoneEnabled(prefs,c)} onChange={e=>change(c,'phone',e.target.checked)}/></div>)}
 {staff&&<div className="rounded-xl border p-3 space-y-3"><h3 className="font-bold text-sm">Advisor communications</h3>{([['advisor_coach_reply_alerts','Generate meaningful recorded coach reply alerts',true],['advisor_email_sent_alerts','Generate athlete email sent alerts',false],['advisor_daily_digest','Daily recruiting email summary (when configured)',false]] as const).map(([k,label,defaultValue])=><label key={k} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 accent-red-600" checked={prefs[k]??defaultValue} disabled={busy} onChange={e=>setPrefs((old:any)=>({...old,[k]:e.target.checked}))}/>{label}</label>)}</div>}
 <div className="flex flex-wrap items-center gap-3 border-t pt-4"><Smartphone size={21}/><div className="flex-1"><h3 className="text-sm font-bold">Phone Notifications</h3><p className="text-xs text-slate-500">Manage notifications on your smartphone.</p></div><Link href="/settings#notifications" className="btn !text-xs" onClick={onClose}>Manage Devices</Link></div></>}
 {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
 </div><div className="flex justify-end gap-2 border-t p-4"><button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="btn btn-red" disabled={!prefs||busy} onClick={()=>void save()}>{busy?'Saving…':'Save Preferences'}</button></div></dialog>
}
