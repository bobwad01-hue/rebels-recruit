'use client';
import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {ChevronDown,Lock} from 'lucide-react';
import {createClient} from '@/lib/supabase-browser';
export default function OfferDocumentAccess({athleteId,offerId,readOnly=false,uploadArea,defaultOpen=false}:{athleteId:string;offerId:string;readOnly?:boolean;uploadArea?:ReactNode;defaultOpen?:boolean}){
 const c=useMemo(()=>createClient(),[]),folder=athleteId+'/'+offerId;
 const [items,setItems]=useState<string[]>([]),[shares,setShares]=useState<any[]>([]),[parents,setParents]=useState<any[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function load(){
  const {data:shared,error:shareError}=await c.from('athlete_offer_document_shares').select('object_name,parent_user_id').eq('athlete_user_id',athleteId).eq('offer_id',offerId);
  if(shareError){setError('Document access could not be loaded.');return}
  setShares(shared||[]);
  if(readOnly){setItems((shared||[]).map(s=>s.object_name));return}
  const [docs,access]=await Promise.all([c.storage.from('offer-documents').list(folder,{limit:100}),c.from('parent_guardian_access').select('parent_user_id').eq('athlete_user_id',athleteId).eq('status','active')]);
  if(docs.error||access.error){setError('Document list or sharing access could not be loaded.');return}
  setItems((docs.data||[]).map(d=>folder+'/'+d.name));
  const ids=(access.data||[]).map(a=>a.parent_user_id);if(!ids.length){setParents([]);return}
  const profiles=await c.from('profiles').select('id,full_name').in('id',ids);if(profiles.error){setParents([]);return}
  setParents((profiles.data||[]).filter(p=>p.full_name));
 }
 useEffect(()=>{void load()},[folder,readOnly]);
 async function download(path:string){setBusy(true);setError('');try{const {data,error}=await c.storage.from('offer-documents').download(path);if(error||!data)throw Error();const u=URL.createObjectURL(data);const a=document.createElement('a');a.href=u;a.download=path.split('/').pop()!.replace(/^[^_]+_/,'');a.click();setTimeout(()=>URL.revokeObjectURL(u),30000)}catch{setError('Document unavailable or access revoked.')}finally{setBusy(false)}}
 async function toggle(path:string,parentId:string){setBusy(true);setError('');try{const existing=shares.some(s=>s.object_name===path&&s.parent_user_id===parentId);const r=existing?await c.from('athlete_offer_document_shares').delete().eq('object_name',path).eq('parent_user_id',parentId).eq('athlete_user_id',athleteId):await c.from('athlete_offer_document_shares').insert({athlete_user_id:athleteId,offer_id:offerId,object_name:path,parent_user_id:parentId});if(r.error)throw Error();await load()}catch{setError('Could not change document sharing.')}finally{setBusy(false)}}
 async function remove(path:string){if(!confirm('Remove this document and revoke sharing?'))return;setBusy(true);setError('');try{const r=await c.from('athlete_offer_document_shares').delete().eq('athlete_user_id',athleteId).eq('object_name',path);if(r.error)throw Error();const d=await c.storage.from('offer-documents').remove([path]);if(d.error)throw Error();await load()}catch{setError('Could not remove document.')}finally{setBusy(false)}}
 if(readOnly&&!items.length&&!error)return null;
 return <details open={defaultOpen||undefined} className={uploadArea?'group rounded-lg border border-slate-200':'group mt-1'}><summary className={'flex items-center justify-between gap-2 cursor-pointer list-none font-semibold text-sm [&::-webkit-details-marker]:hidden '+(uploadArea?'px-3 py-3':'')}>{readOnly?'Shared Offer Documents':'Offer Documents'} ({items.length})<ChevronDown size={16} aria-hidden="true" className="shrink-0 text-slate-500 group-open:rotate-180"/></summary><div className={uploadArea?'px-3 pb-3 space-y-2':'space-y-2'}>{!readOnly&&uploadArea}{!readOnly&&<p className="flex items-center gap-1.5 text-xs text-slate-500 my-2"><Lock size={12} aria-hidden="true"/>Private unless you share a specific document with an active parent or guardian.</p>}{error&&<p role="alert" className="text-xs text-red-700">{error}</p>}{items.map(path=><div key={path} className="py-2 border-t text-sm space-y-2"><div className="flex gap-2 flex-wrap items-center"><span className="flex-1 break-all">{path.split('/').pop()!.replace(/^[^_]+_/,'')}</span><button type="button" className="btn" disabled={busy} onClick={()=>void download(path)}>Download</button>{!readOnly&&<button type="button" className="btn" disabled={busy} onClick={()=>void remove(path)}>Remove</button>}</div>{!readOnly&&parents.map(p=><label key={p.id} className="flex gap-2 items-center text-xs"><input type="checkbox" disabled={busy} checked={shares.some(s=>s.object_name===path&&s.parent_user_id===p.id)} onChange={()=>void toggle(path,p.id)}/>Share with {p.full_name}</label>)}</div>)}</div></details>
}
