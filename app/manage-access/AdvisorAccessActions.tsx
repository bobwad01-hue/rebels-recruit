'use client';
import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {supabase} from '@/lib/supabase';
export default function AdvisorAccessActions({id,name='this advisor'}:{id:string;name?:string}){
 const router=useRouter(),lock=useRef(false);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 async function revoke(){
  if(lock.current||!window.confirm('Revoke access for '+name+'? This ends the individual advisor connection and its associated access. Separate organization and team permissions are not changed. Previously downloaded information cannot be recalled.'))return;
  lock.current=true;setBusy(true);setError('');
  try{
   const c=supabase();const {data:{user},error:authError}=await c.auth.getUser();if(authError||!user)throw Error('Your session has expired. Please sign in again.');
   const {error:e,data}=await c.from('athlete_advisor_assignments').update({status:'revoked',responded_at:new Date().toISOString()}).eq('id',id).eq('athlete_user_id',user.id).eq('status','active').select('id');
   if(e||!data?.length)throw Error(e?.message||'Access status changed. Refresh and try again.');
   router.refresh();
  }catch(e){setError(e instanceof Error?e.message:'Access change could not be confirmed.')}
  finally{setBusy(false);lock.current=false}
 }
 return <div className="flex flex-col items-end gap-1"><button type="button" className="btn !text-red-700" onClick={revoke} disabled={busy}>{busy?'Revoking...':'Revoke Access'}</button>{error&&<div role="alert" className="text-xs text-red-600 max-w-xs">{error}</div>}</div>
}
