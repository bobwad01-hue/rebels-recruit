'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {messageDraftKey} from '@/lib/message-workspace';
type Entry={id:string;thread_id:string;sender_user_id:string;body:string;source_url:string|null;created_at:string;read_at:string|null};
type Thread={id:string;can_delete?:boolean;subject:string;recipient_user_id:string;recipient_name:string|null;updated_at:string;unread:number;messages:Entry[]};
export function usePlatformInbox(enabled:boolean,selectedId:string|null,actorId:string|null){
 const [threads,setThreads]=useState<Thread[]>([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[drafts,setDrafts]=useState<Record<string,string>>({});
 const lock=useRef(false),generation=useRef(0);
 const load=useCallback(async()=>{
  if(!enabled)return;const token=++generation.current;
  try{const res=await fetch('/api/platform/messages',{cache:'no-store'});const data=await res.json();if(!res.ok)throw Error(data.error||'Support messages could not be loaded.');if(token===generation.current){setThreads(data.threads||[]);setError('')}}
  catch(e){if(token===generation.current)setError(e instanceof Error?e.message:'Support messages could not be loaded.')}
  finally{if(token===generation.current)setLoading(false)}
 },[enabled]);
 useEffect(()=>{if(!enabled){generation.current++;setThreads([]);setLoading(false);return}setLoading(true);void load();const timer=window.setInterval(()=>void load(),30000);return()=>{generation.current++;window.clearInterval(timer)}},[enabled,load,actorId]);
 const current=threads.find(t=>t.id===selectedId);
 useEffect(()=>{if(!enabled||!current?.unread)return;let active=true;const id=current.id;void fetch('/api/platform/messages',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({thread_id:id})}).then(async res=>{if(active&&res.ok){setThreads(old=>old.map(t=>t.id===id?{...t,unread:0}:t));window.dispatchEvent(new Event('rltnl:platform-messages-updated'))}}).catch(()=>{});return()=>{active=false}},[enabled,current?.id,current?.unread]);
 const key=actorId&&selectedId?messageDraftKey(actorId,'support',selectedId):'';
 useEffect(()=>{if(!key||!enabled)return;try{setDrafts(old=>key in old?old:{...old,[key]:localStorage.getItem(key)||''})}catch{}},[key,enabled]);
 const draft=key?drafts[key]||'':'';
 function setDraft(value:string){if(!key||!enabled)return;setDrafts(old=>({...old,[key]:value}));try{if(value.trim())localStorage.setItem(key,value);else localStorage.removeItem(key)}catch{}}
 async function send(){if(!enabled||!current||!draft.trim()||lock.current||!navigator.onLine)return;lock.current=true;setBusy(true);setError('');
  try{const res=await fetch('/api/platform/messages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({thread_id:current.id,body:draft.trim()})});const data=await res.json();if(!res.ok)throw Error(data.error||'Could not send reply.');setDraft('');await load();window.dispatchEvent(new Event('rltnl:platform-messages-updated'))}
  catch(e){setError(e instanceof Error?e.message:'Could not send reply.')}
  finally{lock.current=false;setBusy(false)}
 }
 async function remove(){
  if(!enabled||!current?.can_delete||lock.current||!navigator.onLine)return false;
  const id=current.id;lock.current=true;setBusy(true);setError('');
  try{
   const res=await fetch('/api/platform/messages',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({thread_id:id})});
   const data=await res.json();if(!res.ok)throw Error(data.error||'Could not delete the support conversation.');
   generation.current++;setLoading(false);setThreads(old=>old.filter(t=>t.id!==id));setDraft('');
   window.dispatchEvent(new Event('rltnl:platform-messages-updated'));void load();return true;
  }catch(e){setError(e instanceof Error?e.message:'Could not delete the support conversation.');return false}
  finally{lock.current=false;setBusy(false)}
 }
 return {threads:enabled?threads:[],loading:enabled&&loading,busy,error,load,draft,setDraft,send,remove}
}
