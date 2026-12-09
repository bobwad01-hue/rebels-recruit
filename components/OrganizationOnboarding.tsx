import {Users,CheckCircle2,ShieldCheck} from "lucide-react";
type Member={userId:string;role:string;profile?:{profile_completed_at?:string|null}|null;linkedAthletes?:{id:string}[]};
type Team={id:string;name:string;archived_at?:string|null};
type Staff={user_id:string;profile?:{profile_completed_at?:string|null}|null};
export default function OrganizationOnboarding({teams,roster,staff,defaultOpen=false,onInvite}:{teams:Team[];roster:{teamId:string;members:Member[]}[];staff:Staff[];defaultOpen?:boolean;onInvite?:(teamId:string)=>void}){
 const active=teams.filter(t=>!t.archived_at);
 const byTeam=active.map(t=>{
  const members=roster.find(r=>r.teamId===t.id)?.members||[];
  const athletes=new Map(members.filter(m=>m.role==="athlete").map(m=>[m.userId,m]));
  const parents=members.filter(m=>m.role==="parent");
  const linked=new Set(parents.flatMap(m=>(m.linkedAthletes||[]).map(a=>a.id)).filter(id=>athletes.has(id)));
  const coaches=new Map(members.filter(m=>m.role==="advisor"||m.role==="admin").map(m=>[m.userId,m]));
  return {id:t.id,name:t.name,athletes,parents,linked,coaches};
 });
 const allAthletes=new Map(byTeam.flatMap(t=>Array.from(t.athletes.entries())));
 const linked=new Set(byTeam.flatMap(t=>Array.from(t.linked)));
 const coaches=new Map([...staff.map(s=>[s.user_id,s.profile] as const),...byTeam.flatMap(t=>Array.from(t.coaches.entries()).map(([id,m])=>[id,m.profile] as const))]);
 const completed=Array.from(allAthletes.values()).filter(a=>a.profile?.profile_completed_at).length;
 const coachComplete=Array.from(coaches.values()).filter(p=>p?.profile_completed_at).length;
 return <details open={defaultOpen||undefined} className="card p-5 sm:p-6 my-5"><summary className="cursor-pointer font-black text-lg">Onboarding Progress</summary>
  <p className="text-xs text-slate-500 mt-2">Counts reflect registered members of active teams in your authorized scope. Expected roster sizes are not configured.</p>
  <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3">{[
    {label:"Registered athletes",value:allAthletes.size,icon:<Users size={16}/>},
    {label:"Profiles complete",value:completed+" / "+allAthletes.size,icon:<CheckCircle2 size={16}/>},
    {label:"Linked to a parent",value:linked.size+" / "+allAthletes.size,icon:<Users size={16}/>},
    {label:"Staff profiles complete",value:coachComplete+" / "+coaches.size,icon:<ShieldCheck size={16}/>}
  ].map(m=><div key={m.label} className="rounded-xl border p-3"><div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">{m.icon}{m.label}</div><p className="text-2xl font-black tabular-nums mt-2">{m.value}</p></div>)}</div>
  <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[540px] text-sm text-left"><thead><tr className="border-b bg-slate-50">{["Team","Registered","Profile complete","Linked parent","Staff complete",...(onInvite?["Invitations"]:[])].map(l=><th key={l} className="p-2 text-xs">{l}</th>)}</tr></thead><tbody>{byTeam.map(t=><tr key={t.id} className="border-b"><th className="p-2 font-semibold">{t.name}</th><td className="p-2">{t.athletes.size}</td><td className="p-2">{Array.from(t.athletes.values()).filter(m=>m.profile?.profile_completed_at).length} / {t.athletes.size}</td><td className="p-2">{t.linked.size} / {t.athletes.size}</td><td className="p-2">{Array.from(t.coaches.values()).filter(m=>m.profile?.profile_completed_at).length} / {t.coaches.size}</td>{onInvite&&<td className="p-2"><button type="button" className="btn !min-h-[32px] !px-3 !py-1 whitespace-nowrap text-xs" onClick={()=>onInvite(t.id)}>Access &amp; Invite</button></td>}</tr>)}</tbody></table></div>
 </details>
}
