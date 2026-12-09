'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {AlertCircle,ExternalLink,Mail,RefreshCw,ShieldCheck,Unplug,CheckCircle2,ArrowRight} from 'lucide-react';
import {createClient} from '@/lib/supabase-browser';
import {isSendOnlyGmailScope} from '@/lib/gmail-feature-mode';

type State={gmail_connected?:boolean;gmail_scope?:string|null;connected_at?:string|null};
const errors:Record<string,string>={
 cancelled:'Google authorization was cancelled. Connect or reconnect when you are ready.',
 'oauth-error':'Google could not complete authorization. Try again.',
 'invalid-state':'The authorization session expired or could not be verified. Start again from this page.',
 'not-configured':'Google authorization is temporarily unavailable. Contact RLTNL support if this continues.',
 'token-exchange-failed':'Google could not complete the connection. Try reconnecting.',
 'refresh-token-missing':'Google did not provide a reusable authorization. Reconnect and approve sending access.',
 'send-permission-missing':'Gmail sending permission was not granted. Reconnect and approve the requested permission.',
 'unexpected-read-permission':'Google returned permissions beyond sending. No new authorization was saved. Review your Google Account connections, remove the old RLTNL grant, then reconnect for sending only.',
 'legacy-grant':'Your previous Gmail authorization must be disconnected and revoked before you reconnect for sending only.',
 'token-storage-failed':'The authorization could not be saved. Try reconnecting.',
 'status-update-failed':'Authorization was received, but the connection status could not be updated. Reconnect to finish setup.',
 'connection-failed':'The connection could not be completed. Try reconnecting.',
 invalid:'The requested Google service is unavailable.'
};
export default function GoogleWorkspaceSettings({inEmailWorkspace=false,oauthResult}:{inEmailWorkspace?:boolean;oauthResult?:string|null}={}){
 const client=useMemo(()=>createClient(),[]);
 const [state,setState]=useState<State>({});
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [message,setMessage]=useState(''),[error,setError]=useState(''),[loadError,setLoadError]=useState('');
 const [result,setResult]=useState<string|null>(oauthResult||null),[verified,setVerified]=useState(false);
 const connectHref='/api/google/connect?service=gmail'+(inEmailWorkspace?'&return_to='+encodeURIComponent('/compose-email?tab=google'):'');
 async function load(){
  setLoading(true);setLoadError('');setVerified(false);
  try{
   const {data:{user},error:authError}=await client.auth.getUser();
   if(authError||!user)throw Error('Sign in again to review your Gmail connection.');
   const {data,error:readError}=await client.from('google_workspace_connections').select('gmail_connected,gmail_scope,connected_at').eq('user_id',user.id).maybeSingle();
   if(readError)throw Error('Your connection status could not be loaded. Try again.');
   setState(data||{});
   window.dispatchEvent(new CustomEvent('rltnl:gmail-connection-changed',{detail:{connected:data?.gmail_connected===true}}));
  }catch(e){setLoadError(e instanceof Error?e.message:'Connection status is unavailable.')}
  finally{setLoading(false)}
 }
 useEffect(()=>{void load()},[]);
 useEffect(()=>{setResult(inEmailWorkspace?oauthResult||null:new URLSearchParams(window.location.search).get('google'))},[oauthResult,inEmailWorkspace]);
 async function disconnect(){
  if(busy||!window.confirm('Disconnect Gmail? RLTNL will request revocation of its Google authorization and remove the saved token. Your Gmail messages and recruiting history will not be deleted. If Google sign-in shares this authorization, you may need to sign in again.'))return;
  setBusy(true);setMessage('');setError('');setResult(null);setVerified(false);
  try{
   const res=await fetch('/api/google/disconnect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({service:'gmail'})});
   const data=await res.json().catch(()=>({})) as {error?:string};
   if(!res.ok)throw Error(data.error||'Could not disconnect Gmail.');
   setMessage('Gmail disconnected. Google authorization revoked or already invalid, and the saved token removed.');
   await load();
  }catch(e){setError(e instanceof Error?e.message:'Could not disconnect Gmail.');await load()}
  finally{setBusy(false)}
 }
 async function checkConnection(){
  setBusy(true);setMessage('');setError('');setResult(null);setVerified(false);
  try{
   const res=await fetch('/api/google/gmail/check',{method:'POST',cache:'no-store'});
   const data=await res.json().catch(()=>({}));
   if(!res.ok||data.ok!==true)throw Error(data.error||'Could not verify Gmail. Try again or reconnect.');
   setVerified(true);setMessage('Google authorization verified. No email was sent.');
  }catch(e){setError(e instanceof Error?e.message:'Could not verify Gmail. Try again or reconnect.')}
  finally{setBusy(false)}
 }
 const gmail=Boolean(state.gmail_connected);
 const legacyReadGrant=gmail&&!isSendOnlyGmailScope(state.gmail_scope);
 const status=loading?'Checking connection…':loadError?'Status unavailable':legacyReadGrant?'Reconnect required':verified?'Authorization verified':gmail?'Connected for sending':'Not connected';
 const feedback=error||(result&&result!=='gmail-connected'?errors[result]||'Google connection could not be confirmed. Try again.':'');
 return <div className="card p-4 sm:p-6 space-y-5">
  <div className="flex items-start gap-3"><div className="h-11 w-11 rounded-xl bg-slate-100 flex items-center justify-center shrink-0"><Mail size={23}/></div><div><h2 className="font-black text-lg">{inEmailWorkspace?'Google Connection':'Google Connections'}</h2><p className="text-sm text-slate-600 mt-1">Connect the Gmail account you use for recruiting. This is separate from signing in with Google.</p></div></div>
  {feedback&&<div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 flex gap-2" role="alert"><AlertCircle size={17} className="shrink-0"/><span>{feedback}</span></div>}
  {(message||result==='gmail-connected'&&!loading&&!loadError&&gmail)&&<div className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800" role="status">{message||'Gmail authorization saved successfully.'}</div>}
  <section className="rounded-xl border p-4 space-y-4">
   <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-black">Gmail — sending only</h3><p className="text-sm text-slate-600 mt-1">Send recruiting emails directly from RLTNL.</p></div><span className={'inline-flex items-center gap-1 text-sm font-semibold '+(!loading&&!loadError&&legacyReadGrant?'text-amber-800':!loading&&!loadError&&gmail?'text-green-700':'text-slate-600')}>{!loading&&!loadError&&gmail&&!legacyReadGrant&&<CheckCircle2 size={16}/>} {status}</span></div>
   {loadError?<div role="alert" className="text-sm text-amber-900">{loadError} <button type="button" className="btn ml-2" onClick={()=>void load()} disabled={loading||busy}>Retry</button></div>:!loading&&<><div className="text-sm text-slate-600">{gmail?<p>Saved authorization{state.connected_at?' · '+new Date(state.connected_at).toLocaleDateString():''}. Check your connection if emails fail to send. You can reconnect to choose the Google account again.</p>:<p>Choose your recruiting Gmail account and approve permission to send email. You will return here after authorization.</p>}</div><div className="flex flex-wrap gap-2">
    {!legacyReadGrant&&<a className={'btn btn-red '+(busy?'pointer-events-none opacity-50':'')} aria-disabled={busy} href={busy?undefined:connectHref}>{gmail?<RefreshCw size={16}/>:<ExternalLink size={16}/>} {gmail?'Reconnect Gmail':'Connect Gmail'}</a>}
    {gmail&&<>{!legacyReadGrant&&<button type="button" className="btn" disabled={busy} onClick={()=>void checkConnection()}>Check Connection</button>}<button type="button" className={legacyReadGrant?'btn btn-red':'btn'} disabled={busy} onClick={()=>void disconnect()}><Unplug size={15}/> {legacyReadGrant?'Disconnect & Revoke':'Disconnect'}</button></>}
   </div>{busy&&<p role="status" className="text-xs text-slate-500">Working…</p>}</>}
   {legacyReadGrant&&<p className="text-xs text-amber-800">Your older authorization includes permissions we no longer use. Disconnect & Revoke, then Connect Gmail to approve sending only. Your recruiting history stays intact. You can also review access in <a className="underline font-semibold" href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">your Google Account connections</a>.</p>}
  </section>
  <section className="rounded-xl border p-4 space-y-2"><h3 className="flex items-center gap-2 font-bold"><ShieldCheck size={18}/> How Gmail works with RLTNL</h3><p className="text-sm text-slate-600">Outgoing recruiting emails are recorded in Recruiting Activity. Coach replies arrive directly in your Gmail inbox. RLTNL does not read or automatically import incoming Gmail messages.</p><p className="text-sm text-slate-600">Log coach replies manually in Email History. Disconnecting revokes Google authorization and removes RLTNL's saved token, not your emails or recruiting history.</p><p className="text-xs text-slate-500">Before leaving for Google, save your draft and be prepared to reattach any files; attachments are not saved in drafts.</p></section>
  {inEmailWorkspace&&<div className="flex flex-wrap gap-2"><Link href="/compose-email" className="btn">Back to Compose <ArrowRight size={15}/></Link><Link href="/compose-email?tab=history" className="btn">Email History</Link></div>}
 </div>;
}
