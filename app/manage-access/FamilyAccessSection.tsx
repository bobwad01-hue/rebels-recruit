'use client';
import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';

export default function FamilyAccessSection({id,status,name,canApprove}:{id:string;status:string;name:string;canApprove:boolean}){
 const router=useRouter(),lock=useRef(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 // Full Parent / Guardian Access: change the whole connection, never individual permissions.
 async function change(next:'active'|'declined'|'revoked'){
  if(lock.current||next==='active'&&!canApprove)return;
  if(next==='revoked'&&!window.confirm('Revoke access for '+name+'? This ends their approved Parent / Guardian connection. They will no longer be able to access your private recruiting information through this connection. Previously downloaded information cannot be recalled.'))return;
  if(next==='active'&&status!=='pending'&&!window.confirm('Restore access for '+name+'? This restores full Parent / Guardian Access, subject to private-content exceptions. Previously shared offer documents may become accessible again.'))return;
  lock.current=true;setBusy(true);setError('');
  try{
   const response=await fetch('/api/access-requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'family_status',requestId:id,status:next})});
   const result=await response.json();if(!response.ok||result.status!==next)throw Error(result.error||'Unable to verify the access change.');
   router.refresh();
  }catch(e){setError(e instanceof Error?e.message:'Access change could not be confirmed. Refresh and try again.')}
  finally{lock.current=false;setBusy(false)}
 }
 return <div className="space-y-1"><div className="flex flex-wrap gap-2 justify-end">{status==='pending'?<><button type="button" className="btn" disabled={busy} onClick={()=>change('declined')}>Not My Parent / Guardian</button><button type="button" className="btn btn-red" disabled={busy||!canApprove} onClick={()=>change('active')}>Confirm Parent / Guardian</button></>:status==='active'?<button type="button" className="btn !text-red-700" disabled={busy} onClick={()=>change('revoked')}>Revoke Access</button>:<button type="button" className="btn" disabled={busy||!canApprove} onClick={()=>change('active')}>Restore Access</button>}</div>{busy&&<p role="status" className="text-xs text-slate-500 text-right">Updating access…</p>}{error&&<p role="alert" className="text-xs text-red-700">{error}</p>}</div>
}
