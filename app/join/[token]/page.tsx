'use client';
import {useEffect,useRef,useState} from 'react';
import {useParams,useRouter} from 'next/navigation';
import Link from 'next/link';
import {PrimaryBrand} from '@/components/BrandLogo';
import {createClient} from '@/lib/supabase-browser';
import {allowsAdvisorTeamSelection,allowsTeamAdminSelection} from '@/lib/staff-invitation-teams';

type Invitation = { role:string;team_id:string|null;requires_approval:boolean;personalized?:boolean;organization?:{name?:string};team?:{name?:string};advisorTeams?:{id:string;name:string}[];requestStatus?:string|null };
function statusText(status?:string|null) {
 return status==='declined'?'Your staff request was declined. Contact your administrator.':status==='pending'?'Your staff access request has been sent for Admin approval.':'Your access request has already been reviewed.';
}
export default function JoinPage(){
 const p=useParams(),router=useRouter(),token=String(p?.token||'');
 const[data,setData]=useState<Invitation|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState(''),[selected,setSelected]=useState<string[]>([]),[adminSelected,setAdminSelected]=useState<string[]>([]);
 const autoJoinStarted=useRef(false);
 useEffect(()=>{let live=true;setData(null);setError('');setDone('');setSelected([]);setAdminSelected([]);
 fetch('/api/join?token='+encodeURIComponent(token),{cache:'no-store'}).then(async r=>{
   const d=await r.json();if(!r.ok)throw new Error(d.error);if(!live)return;
   const{data:{user}}=await createClient().auth.getUser();if(!live)return;
   if(!user){router.replace('/signup?join_token='+encodeURIComponent(token));return;}
   setData(d);if(d.requestStatus)setDone(d.personalized&&d.requestStatus==='approved'?'You have already accepted this invitation.':statusText(d.requestStatus));
   if(d.role==='family'&&!autoJoinStarted.current){autoJoinStarted.current=true;void join([]);}
 }).catch(e=>{if(live)setError(e.message)});return()=>{live=false}},[token,router]);
 async function join(advisorTeamIds:string[],teamAdminTeamIds:string[]=[]){
   setBusy(true);setError('');
   try{
     const r=await fetch('/api/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,advisorTeamIds,teamAdminTeamIds})});
     const d=await r.json();if(r.status===401){router.push('/signup?join_token='+encodeURIComponent(token));return}
     if(!r.ok)throw new Error(d.error||'Could not join.');
     if(d.next){if(['parent','athlete','advisor','admin'].includes(d.role)){try{window.localStorage.setItem('rr-active-view',d.role)}catch{}}window.location.assign(d.next);return}
     setDone(statusText(d.requestStatus||(d.pending?'pending':'approved')));
   }catch(e){setError(e instanceof Error?e.message:'Could not join.')}
   finally{setBusy(false)}
 }
 const chooseTeams=data && allowsAdvisorTeamSelection(data);
 const chooseAdminTeams=data && allowsTeamAdminSelection(data);
 const roleLabel=data?.role==='family'?'Athlete or Parent/Guardian':data?.role==='advisor_team_admin'?'Advisor / Coach + Team Admin':data?.role==='advisor_admin_team_admin'?'Organization Admin + Team Admin + Advisor / Coach':data?.role==='advisor_admin'?'Organization Admin + Advisor / Coach':data?.role==='admin'?'Organization Admin':data?.role==='advisor'?'Advisor / Coach':data?.role||'';
 return <div className="min-h-screen grid place-items-center p-6 bg-slate-50"><div className="card p-8 w-full max-w-lg bg-white">
   <PrimaryBrand className="text-xl justify-center"/>
   {error&&<p role="alert" className="mt-5 text-sm font-semibold text-red-600">{error}</p>}
   {!data?(!error&&<p className="mt-8 muted">Loading access link…</p>):<>
     <h1 className="text-2xl font-black mt-8">Join {data.organization?.name||'RLTNL Recruiting'}</h1>
     <div className="rounded-xl bg-slate-50 border p-4 mt-4"><div className="text-xs font-semibold text-slate-500">Invited as</div><div className="font-black mt-1">{roleLabel}</div>
       {data.team?.name&&<p className="text-sm mt-1">{data.team.name}</p>}
     </div>
     {done?<><div className="mt-6 rounded-xl bg-green-50 border border-green-200 p-4 text-sm font-semibold">{done}</div><Link href={data.personalized?'/auth/callback':'/invitation-required'} className="btn btn-red w-full mt-4 text-center">{data.personalized?'Continue':'Check Access Status'}</Link></>:<>
       {chooseAdminTeams&&<fieldset className="mt-6"><legend className="font-bold">Which teams do you manage?</legend><p className="muted text-sm mt-1">Choose the teams where you need Team Admin access. You will automatically have recruiting access to eligible players on those teams, including players who join later. Individual Advisor relationships are separate.</p>
         <div className="max-h-72 overflow-y-auto rounded-xl border mt-3 divide-y">
           {(data.advisorTeams||[]).map(t=><label key={t.id} className="flex gap-3 items-center px-4 py-3 text-sm cursor-pointer"><input type="checkbox" className="h-4 w-4 shrink-0 accent-red-600" checked={adminSelected.includes(t.id)} disabled={busy} onChange={e=>setAdminSelected(ids=>e.target.checked?[...ids,t.id]:ids.filter(id=>id!==t.id))}/><span>{t.name}</span></label>)}
           {!data.advisorTeams?.length&&<p className="p-4 text-sm muted">No active teams are available.</p>}
         </div>
       </fieldset>}
       {chooseTeams&&<fieldset className="mt-6"><legend className="font-bold">Which teams do you coach or advise?</legend><p className="muted text-sm mt-1">Select all that apply. You can request additional team access later.</p>
         <div className="max-h-72 overflow-y-auto rounded-xl border mt-3 divide-y">
           {(data.advisorTeams||[]).map(t=><label key={t.id} className="flex gap-3 items-center px-4 py-3 text-sm cursor-pointer"><input type="checkbox" className="h-4 w-4 shrink-0 accent-red-600" checked={selected.includes(t.id)} disabled={busy} onChange={e=>setSelected(ids=>e.target.checked?[...ids,t.id]:ids.filter(id=>id!==t.id))}/><span>{t.name}</span></label>)}
           {!data.advisorTeams?.length&&<p className="p-4 text-sm muted">No active teams are available.</p>}
         </div>
       </fieldset>}
       <button onClick={()=>join(selected,adminSelected)} disabled={busy||Boolean(chooseAdminTeams&&!adminSelected.length)} className="btn btn-red w-full mt-6">{busy?'Submitting…':data.personalized?'Accept Invitation':['admin','advisor','advisor_admin','advisor_team_admin','advisor_admin_team_admin'].includes(data.role)||data.requires_approval?'Submit Access Request':'Continue'}</button>
       {data.personalized?<p className="text-xs text-center muted mt-3">Your access will be granted immediately. Your existing account and roles will be preserved.</p>: (['admin','advisor','advisor_admin','advisor_team_admin','advisor_admin_team_admin'].includes(data.role)||data.requires_approval)&&<p className="text-xs text-center muted mt-3">Your request will be reviewed by an authorized administrator.</p>}
     </>}
   </>}
 </div></div>
}
