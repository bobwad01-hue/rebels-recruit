"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock3, UserRoundCheck, XCircle, Building2, ArrowRight, UserPlus } from "lucide-react";
import AppShell from "@/components/AppShell";
import PageHeader from "@/components/PageHeader";
import { createClient } from "@/lib/supabase-browser";

type Team = { id: string; name: string; age_group?: string | null };
type Org = { id: string; name: string; branch_name?: string | null; city?: string; state?: string; teams: Team[] };
type Request = { id: string; organization_id: string | null; team_ids: string[]; role: string; status: string; requested_at: string; athlete_user_id?: string | null; athlete_name?: string | null; athlete_jersey_number?: string | number | null; athlete_class_year?: string | number | null; athlete_positions?: string[] | null };
type OrganizationRole = {organization_id:string;role:string};
type TeamRole = {team_id:string;role:string};
const titles: Record<string,string> = { athlete: "Athlete", parent: "Parent / Guardian", advisor: "Advisor / Coach", admin: "Organization Admin", team_admin: "Team Admin", org_admin: "Organization Admin" };
const sortTeams = (list: Team[]) => [...list].sort((a,b)=>{
  const age=(t:Team)=>Number((t.age_group || t.name).match(/\d+/)?.[0] || 999);
  return age(a)-age(b) || a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:"base"});
});
export default function AccessRequests() {
  const [accountRole, setAccountRole] = useState("athlete");
  const initialRoleLoaded = useRef(false);
  const [requestedRole, setRequestedRole] = useState("athlete");
  const [organizations, setOrganizations] = useState<Org[]>([]);
  const [requests, setRequests] = useState<Request[]>([]);
  const [organizationRoles,setOrganizationRoles]=useState<OrganizationRole[]>([]);
  const [teamRoles,setTeamRoles]=useState<TeamRole[]>([]);
  const [requestOpen,setRequestOpen]=useState(false);
  const [orgId, setOrgId] = useState("");
  const [teams, setTeams] = useState<string[]>([]);
  const [athleteEmail, setAthleteEmail] = useState("");
  const [incoming, setIncoming] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const selectedOrg = useMemo(() => organizations.find(o => o.id === orgId), [organizations,orgId]);
  async function load() {
    setLoading(true);setError("");setLoadFailed(false);
    try {
      const c = createClient();
      const { data: { user } } = await c.auth.getUser();
      if (!user) throw new Error("Please sign in.");
      const [profile, mine, athlete] = await Promise.all([
        c.from("profiles").select("app_role").eq("id",user.id).single(),
        fetch("/api/access-requests?view=mine",{cache:"no-store"}).then(r=>r.json().then(d=>({ok:r.ok,...d}))),
        fetch("/api/access-requests?view=athlete",{cache:"no-store"}).then(r=>r.json().then(d=>({ok:r.ok,...d}))),
      ]);
      if (!mine.ok) throw new Error(mine.error || "Unable to load access requests.");
      if (profile.error) throw new Error("Unable to load your account role.");
      const role = profile.data?.app_role || "athlete";
      setAccountRole(role);
      if (!initialRoleLoaded.current) {
        setRequestedRole(role === "advisor" ? "advisor" : role);
        setRequestOpen(role === "advisor" && !(mine.organizationRoles || []).length && !(mine.teamRoles || []).length);
        initialRoleLoaded.current = true;
      }
      setOrganizations(mine.organizations || []);setRequests(mine.requests || []);
      setOrganizationRoles(mine.organizationRoles || []);setTeamRoles(mine.teamRoles || []);
      setIncoming(athlete.ok ? athlete.requests || [] : []);
      setOrgId(previous => previous || mine.organizations?.[0]?.id || "");
    } catch(e) { setLoadFailed(true);setRequests([]);setError(e instanceof Error ? e.message : "Unable to load requests."); }
    finally { setLoading(false); }
  }
  useEffect(()=>{load()},[]);
  async function post(body: any, success: string) {
    setBusy(true);setError("");setMessage("");
    try {
      const r = await fetch("/api/access-requests",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const d = await r.json();if(!r.ok)throw new Error(d.error||"Unable to update request.");
      setMessage(success);
      if (body.action === "submit" && body.role === "parent") setAthleteEmail("");
      if (body.action === "submit" && body.role !== "parent") {setTeams([]);setRequestOpen(false);}
      await load();
    }catch(e){setError(e instanceof Error?e.message:"Unable to update request.")}
    finally{setBusy(false)}
  }
  function toggleTeam(id:string){setTeams(current=>current.includes(id)?current.filter(x=>x!==id):[...current,id])}
  const requestName = (r:Request) => {
    if (r.role !== "parent") return organizations.find(o => o.id === r.organization_id)?.name || "Organization";
    const jersey = r.athlete_jersey_number == null || String(r.athlete_jersey_number).trim() === "" ? "" : ` · Jersey #${r.athlete_jersey_number}`;
    const duplicate = requests.some(other => other.id !== r.id && other.role === "parent" && other.athlete_name === r.athlete_name && String(other.athlete_jersey_number ?? "") === String(r.athlete_jersey_number ?? ""));
    return `${r.athlete_name || "Athlete connection"}${jersey}${duplicate && r.athlete_user_id ? ` · Roster record ${r.athlete_user_id.slice(0, 8)}` : ""}`;
  };
  const isParent = accountRole === "parent";
  const isAdvisor = accountRole === "advisor";
  const memberOrgs=organizations.filter(o=>organizationRoles.some(r=>r.organization_id===o.id)||o.teams.some(t=>teamRoles.some(r=>r.team_id===t.id)));
  const matchingPending=requests.filter(r=>r.organization_id===orgId&&r.role===requestedRole&&r.status==="pending");
  const teamRoleForRequest=requestedRole==="team_admin"?"admin":requestedRole;
  const teamStatus=(id:string)=>teamRoles.some(r=>r.team_id===id&&r.role===teamRoleForRequest)?"active":matchingPending.some(r=>r.team_ids.includes(id))?"pending":null;
  const orgAdminBlocked=requestedRole==="org_admin"&&(organizationRoles.some(r=>r.organization_id===orgId&&r.role==="admin")||matchingPending.length>0);
  const selectableTeams=teams.filter(id=>!isAdvisor||!teamStatus(id));
  function openRequest(id?:string){if(id)setOrgId(id);setRequestedRole("advisor");setTeams([]);setRequestOpen(true);}
  const requestTeamNames=(r:Request)=>r.team_ids.map(id=>organizations.find(o=>o.id===r.organization_id)?.teams.find(t=>t.id===id)?.name||"Former or unavailable team").join(" · ");
  // Only active relationships from the authenticated access endpoint receive navigation links.
  const connectedAthletes = isParent ? requests.filter(r=>r.role==="parent"&&r.status==="approved"&&!!r.athlete_user_id) : [];
  const remainingRequests = isParent ? requests.filter(r=>r.role==="parent"&&!connectedAthletes.some(c=>c.id===r.id)) : isAdvisor ? requests.filter(r=>r.role!=="parent") : requests;
  return <AppShell><main className="max-w-4xl mx-auto px-4 sm:px-6 py-7 space-y-5">
    <PageHeader eyebrow={isParent?"PARENT / GUARDIAN":"YOUR RLTNL COMMUNITY"} title={isParent?"Athlete Access":isAdvisor?"Organization Access":"Organization & Athlete Access"} subtitle={isParent?"Manage your athlete connections and access requests.":isAdvisor?"View your organization and team memberships and request additional access.":"Join an organization, request team access, or connect with your athlete. You can use RLTNL while your request is reviewed."} action={isAdvisor&&!loading&&!loadFailed?<button type="button" className="btn btn-red" onClick={()=>openRequest()} disabled={busy||requestOpen}><UserPlus size={16}/> Request Access</button>:undefined} />
    {error && <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm font-semibold text-red-700">{error}</div>}
    {message && <div role="status" className="rounded-xl bg-green-50 border border-green-200 p-4 text-sm font-semibold text-green-800">{message}</div>}
    {loading ? <div className="card p-6 text-sm text-slate-500">Loading your access…</div> : loadFailed ? <div className="card p-5"><button type="button" className="btn" onClick={()=>load()}>Retry</button></div> : <>
      {accountRole === "athlete" && incoming.length > 0 && <section className="card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2"><UserRoundCheck size={20}/><h2 className="text-lg font-black">Confirm Parent / Guardian Connections</h2><span className="rounded-full bg-red-100 text-red-700 text-xs font-bold px-2 py-1">{incoming.length}</span></div>
        <p className="text-sm text-slate-600">Confirm the parent or guardian relationship once before private recruiting information is shared. You can revoke access later.</p>
        {incoming.map(r=><div key={r.id} className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"><div><div className="font-bold">{r.profile?.full_name||"Parent / Guardian"}</div><div className="text-sm text-slate-500">{r.profile?.email}</div></div><div className="flex gap-2"><button className="btn" disabled={busy} onClick={()=>post({action:"review",requestId:r.id,decision:"declined"},"Connection declined.")}>Not My Parent/Guardian</button><button className="btn btn-red" disabled={busy} onClick={()=>post({action:"review",requestId:r.id,decision:"approved"},"Parent connection confirmed.")}>Confirm Connection</button></div></div>)}
      </section>}
      {isParent&&<section className="card p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-black">Connected Athletes ({connectedAthletes.length})</h2><button type="button" className="btn text-xs" onClick={()=>load()} disabled={busy}>Refresh</button></div>
        {!connectedAthletes.length?<p className="text-sm text-slate-500">No connected athletes yet.</p>:connectedAthletes.map(r=>{
          const name=r.athlete_name||"Athlete connection",initials=name.split(/\s+/).slice(0,2).map(n=>n[0]).join("").toUpperCase(),id=encodeURIComponent(r.athlete_user_id!);
          const metadata=[r.athlete_class_year,r.athlete_positions?.filter(Boolean).join(" / "),r.athlete_jersey_number==null||String(r.athlete_jersey_number).trim()===""?null:`Jersey #${r.athlete_jersey_number}`].filter(Boolean).join(" · ");
          const duplicate=connectedAthletes.some(other=>other.id!==r.id&&other.athlete_name===r.athlete_name&&String(other.athlete_jersey_number??"")===String(r.athlete_jersey_number??""));
          return <div key={r.id} className="rounded-xl border p-4 space-y-3"><div className="flex items-center gap-3"><div aria-hidden="true" className="h-11 w-11 shrink-0 rounded-full bg-slate-100 flex items-center justify-center font-black text-slate-700">{initials}</div><div className="min-w-0 flex-1"><div className="font-bold break-words">{name}</div>{metadata&&<div className="text-xs text-slate-600 mt-1">{metadata}</div>}{duplicate&&<div className="text-xs text-slate-500">Roster record {r.athlete_user_id?.slice(0,8)}</div>}</div><span className="inline-flex items-center gap-1 text-xs font-bold text-green-700"><CheckCircle2 size={15}/>Active access</span></div><div className="flex flex-wrap gap-2"><Link className="btn text-sm" href={`/players/${id}?athlete=${id}`}>View Player 360°</Link><Link className="btn text-sm" href={`/parent?athlete=${id}`}>View Athlete Home <ArrowRight size={15}/></Link></div></div>;
        })}
      </section>}
      {isAdvisor&&<section className="card p-5 sm:p-6 space-y-4">
        <h2 className="text-lg font-black">My Organizations</h2>
        {!memberOrgs.length?<p className="text-sm text-slate-500">No active organization or team memberships yet.</p>:memberOrgs.map(o=>{
          const roles=organizationRoles.filter(r=>r.organization_id===o.id).map(r=>titles[r.role]||r.role);
          const activeTeams=sortTeams(o.teams.filter(t=>teamRoles.some(r=>r.team_id===t.id)));
          const orgLocation=[o.branch_name,[o.city,o.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
          return <div key={o.id} className="rounded-xl border p-4 space-y-4">
            <div className="flex items-center gap-3"><div className="h-11 w-11 shrink-0 rounded-xl bg-slate-100 flex items-center justify-center"><Building2 size={22}/></div><div className="min-w-0 flex-1"><div className="font-bold">{o.name}</div>{orgLocation&&<div className="text-sm text-slate-500">{orgLocation}</div>}</div><span className="inline-flex items-center gap-1 text-xs font-bold text-green-700"><CheckCircle2 size={15}/>Active</span></div>
            <div className="grid sm:grid-cols-2 gap-4 border-t pt-4">
              <div><div className="text-xs font-semibold text-slate-500">Organization roles</div><div className="text-sm font-semibold mt-1">{roles.length?roles.join(" · "):"Team-level access"}</div></div>
              <div><div className="text-xs font-semibold text-slate-500">Team access</div>{activeTeams.length?<div className="space-y-2 mt-1">{activeTeams.map(t=><div key={t.id} className="text-sm"><span className="font-semibold">{t.name}</span><div className="text-xs text-slate-500">{teamRoles.filter(r=>r.team_id===t.id).map(r=>r.role==="admin"?"Team Admin":titles[r.role]||r.role).join(" · ")}</div></div>)}</div>:<div className="text-sm mt-1">No individual team assignments</div>}</div>
            </div>
            <div className="border-t pt-3"><button type="button" className="text-sm font-bold text-red-700 inline-flex items-center gap-2" onClick={()=>openRequest(o.id)} disabled={busy}>Request Additional Team Access <ArrowRight size={15}/></button></div>
          </div>;
        })}
        <p className="text-xs text-slate-500">Organization and team membership do not grant individual athlete recruiting access in Advisor view.</p>
      </section>}
      {(!isAdvisor||requestOpen)&&<section className="card p-5 sm:p-6 space-y-4">
        <div className="flex justify-between items-start gap-3"><div><h2 className="text-lg font-black">{isParent?(connectedAthletes.length?"Connect Another Athlete":"Connect an Athlete"):"Request access"}</h2>{!isParent&&<p className="text-sm text-slate-600 mt-1">Have an invitation link? Open it to join directly. Otherwise, submit a request below.</p>}</div>{isAdvisor&&<button type="button" className="btn" disabled={busy} onClick={()=>{setRequestOpen(false);setTeams([])}}>Close</button>}</div>
        {accountRole==="parent" ? <>
          <label className="block text-sm font-bold" htmlFor="athlete-email">Your athlete's RLTNL account email</label>
          <input id="athlete-email" className="input w-full" type="email" autoComplete="off" value={athleteEmail} onChange={e=>setAthleteEmail(e.target.value)} placeholder="athlete@example.com"/>
          <p className="text-xs text-slate-500">Your athlete must approve your access.</p>
        </> : <>
          <label className="block text-sm font-bold" htmlFor="requested-role">Request type</label>
          <select id="requested-role" className="input w-full" value={requestedRole} onChange={e=>{setRequestedRole(e.target.value);setTeams([])}}>
            {accountRole==="athlete" ? <option value="athlete">Athlete</option> : <><option value="advisor">Advisor / Coach</option><option value="team_admin">Team Admin (organization approval required)</option><option value="org_admin">Organization Admin (verified approval required)</option></>}
          </select>
          <label className="block text-sm font-bold" htmlFor="organization">Organization</label>
          <select id="organization" className="input w-full" value={orgId} onChange={e=>{setOrgId(e.target.value);setTeams([])}}>
            <option value="">Choose an organization</option>
            {organizations.map(o=><option key={o.id} value={o.id}>{o.name}{o.branch_name?` · ${o.branch_name}`:""}{o.city?` (${o.city}, ${o.state})`:""}</option>)}
          </select>
          {requestedRole !== "org_admin" && <fieldset className="rounded-xl border p-4"><legend className="px-2 text-sm font-bold">Team(s) requesting access to</legend>
            <div className={isAdvisor?"grid sm:grid-cols-2 gap-x-4 gap-y-3":"space-y-2"}>{(isAdvisor?sortTeams(selectedOrg?.teams||[]):selectedOrg?.teams||[]).map(t=>{
              const status=isAdvisor?teamStatus(t.id):null;
              return <label key={t.id} className={`flex items-start gap-2 text-sm ${status?"text-slate-500":"cursor-pointer"}`}><input type="checkbox" checked={status==="active"||(!status&&teams.includes(t.id))} disabled={!!status} onChange={()=>toggleTeam(t.id)} className="h-4 w-4 mt-0.5 shrink-0 accent-red-600"/><span>{t.name}{status&&<span className={`block text-xs font-medium ${status==="active"?"text-green-700":"text-amber-700"}`}>{status==="active"?"Already assigned":"Pending approval"}</span>}</span></label>;
            })}</div>
            {!selectedOrg?.teams?.length && <p className="text-sm text-slate-500">No active teams found for this organization.</p>}
          </fieldset>}
          {isAdvisor&&orgAdminBlocked&&<p className="text-sm text-amber-700">{matchingPending.length?"Organization Admin request already pending.":"You already have Organization Admin access."}</p>}
          <p className="text-xs text-slate-500">{requestedRole==="org_admin"?"Organization Admin requests require an existing authorized administrator or RLTNL platform owner to approve.":requestedRole==="team_admin"?"Only an Organization Admin can grant Team Admin privileges.":"An authorized team or organization administrator will review your request."}</p>
        </>}
        <button className="btn btn-red" disabled={busy||(accountRole==="parent"?!athleteEmail.trim():!orgId||(isAdvisor&&orgAdminBlocked)||(requestedRole!=="org_admin"&&!selectableTeams.length))} onClick={()=>post(accountRole==="parent"?{action:"submit",role:"parent",athleteEmail}:{action:"submit",role:requestedRole,organizationId:orgId,teamIds:requestedRole==="org_admin"?[]:selectableTeams},"Your request was submitted.")}>{busy?"Working…":isParent?"Request Access":"Submit Access Request"} <ArrowRight size={15}/></button>
      </section>}
      <section className="card p-5 sm:p-6 space-y-3">
        <h2 className="text-lg font-black">{isParent||isAdvisor?"Access Requests":"Your requests"}</h2>
        {!remainingRequests.length ? <p className="text-sm text-slate-500">{isParent?"No outstanding access requests.":"No access requests yet."}</p> : remainingRequests.map(r=><div key={r.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-4">
          <div className="min-w-0"><div className="font-bold">{requestName(r)}</div><div className="text-xs text-slate-500 mt-1">{titles[r.role]||r.role} · {new Date(r.requested_at).toLocaleDateString()}</div>{isAdvisor&&r.team_ids.length>0&&<div className="text-sm text-slate-600 mt-1">{requestTeamNames(r)}</div>}{isAdvisor&&r.role==="org_admin"&&<div className="text-sm text-slate-600 mt-1">Organization-wide</div>}{isParent&&(r.status==="revoked"||r.status==="declined")&&<div className="text-xs text-slate-600 mt-1">Only the athlete can restore access.</div>}</div>
          <div className="flex items-center gap-3"><span className={`text-xs font-bold inline-flex items-center gap-1 ${r.status==="approved"?"text-green-700":r.status==="pending"?"text-amber-700":"text-slate-500"}`}>{r.status==="approved"?<CheckCircle2 size={15}/>:r.status==="pending"?<Clock3 size={15}/>:<XCircle size={15}/>} {r.status.charAt(0).toUpperCase()+r.status.slice(1)}</span>{r.status==="pending"&&<button className="btn text-xs" disabled={busy} onClick={()=>post({action:"cancel",requestId:r.id},"Request cancelled.")}>Cancel</button>}</div>
        </div>)}
        {!isParent&&<p className="text-xs text-slate-500">Approved access is applied to your account automatically. Refresh your dashboard after approval.</p>}
      </section>
      {isAdvisor?<section className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"><div><div className="font-bold">Looking to advise an athlete?</div><p className="text-sm text-slate-500 mt-1">Request or manage individual athlete access separately.</p></div><Link className="btn shrink-0 self-start sm:self-center" href="/advisors/access">Player Access <ArrowRight size={15}/></Link></section>:<div className="text-sm"><Link className="font-bold text-red-700 hover:underline" href={accountRole==="parent"?"/parent":"/dashboard"}>{isParent?"Return to Home →":"Return to dashboard →"}</Link></div>}
    </>}
  </main></AppShell>;
}
