"use client";
import { loadAdvisorTeamScope, matchesTeamFilter, UNASSIGNED_TEAM } from "@/lib/advisor-team-scope";


import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Search,
  Circle,
  CircleMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import PageHeader from "@/components/PageHeader";
import { AthleteAvatar } from "@/components/RebelsRecruitUI";
import { createClient } from "@/lib/supabase-browser";
import OwnerAdminPlayerAccess from "@/components/OwnerAdminPlayerAccess";
import TeamAdminPlayerAccess from "@/components/TeamAdminPlayerAccess";
import { resolveStaffOrganizationContext } from "@/lib/owner-preview";

const text = (v: any) => String(v || "").toLowerCase();
type AccessFilter = "all" | "active" | "pending" | "available";
const statusRank = (status: string) => status === "active" ? 0 : status === "pending" ? 1 : 2;
const matchesAccessFilter = (status: string, filter: AccessFilter) => filter === "all" || (filter === "available" ? !["active", "pending"].includes(status) : status === filter);

export default function AdvisorAccessPage() {
  const c = createClient();
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(""),
    [message, setMessage] = useState(""),
    [loadError, setLoadError] = useState(""),
    [search, setSearch] = useState(""), [inviteEmail,setInviteEmail]=useState(""), [independent,setIndependent]=useState(false), [previewReadOnly,setPreviewReadOnly]=useState(false);
  const [teamAdminMode,setTeamAdminMode]=useState(false),
  [orgId, setOrgId] = useState(""),
    [viewerRole, setViewerRole] = useState(""),
    [viewerId, setViewerId] = useState(""),
    [players, setPlayers] = useState<any[]>([]),
    [assignments, setAssignments] = useState<any[]>([]), [teams,setTeams]=useState<any[]>([]), [teamMembers,setTeamMembers]=useState<any[]>([]), [selectedTeam,setSelectedTeam]=useState("all"),[advisorFilterTeams,setAdvisorFilterTeams]=useState<any[]|null>(null);
  const [accessFilter,setAccessFilter]=useState<AccessFilter>("all");
  const [requestOpen,setRequestOpen]=useState(false),[emailError,setEmailError]=useState("");
  const requestDialog=useRef<HTMLDialogElement>(null);
  const mutationLock=useRef(false);
  useEffect(() => { load(); }, []);
  useEffect(()=>{
    const dialog=requestDialog.current;
    if(!dialog)return;
    if(requestOpen&&!previewReadOnly&&!dialog.open)dialog.showModal();
    else if((!requestOpen||previewReadOnly)&&dialog.open)dialog.close();
  },[requestOpen,previewReadOnly,loading]);
  function openRequest(){setInviteEmail("");setEmailError("");setRequestOpen(true)}
  function closeRequest(){if(!mutationLock.current)setRequestOpen(false)}
  async function load() {
    setLoading(true);
    setLoadError("");
    const {
      data: { user },
      error: authError,
    } = await c.auth.getUser();
    if (authError) {
      setLoadError("Your account could not be verified. Please try again.");
      setLoading(false);
      return;
    }
    if (!user) {
      setLoading(false);
      return;
    }
    setViewerId(user.id);
    setIndependent(false);setAdvisorFilterTeams(null);
    const activeView=window.localStorage.getItem('rr-active-view');
    if(activeView!=='advisor'){
      const [{data:teamGrants,error:teamGrantError},{data:orgAdmins,error:orgAdminError}]=await Promise.all([
        c.from('team_user_roles').select('team_id').eq('user_id',user.id).eq('role','admin').eq('status','active').limit(1),
        c.from('organization_members').select('organization_id').eq('user_id',user.id).eq('role','admin').eq('status','active').limit(1),
      ]);
      if(teamGrantError||orgAdminError){setLoadError('Your staff access could not be verified.');setLoading(false);return}
      if(teamGrants?.length&&!orgAdmins?.length){setTeamAdminMode(true);setViewerRole('admin');setLoading(false);return}
    }
    setTeamAdminMode(false);
    const qs=typeof window!=="undefined"?new URLSearchParams(window.location.search):new URLSearchParams();const me:any=await resolveStaffOrganizationContext(c,user.id,qs);setPreviewReadOnly(Boolean(qs.get("previewRole")));
    const memberError=me?.error;
    if (memberError) {
      setLoadError("Your organization membership could not be loaded.");
      setLoading(false);
      return;
    }
    if (!me) {
      setViewerRole("advisor");setIndependent(true);
      const {data:as,error:assignmentError}=await c.from("athlete_advisor_assignments").select("id,athlete_user_id,advisor_user_id,status,invited_at,responded_at").eq("advisor_user_id",user.id);
      if(assignmentError){setLoadError("Your player relationships could not be loaded.");setLoading(false);return}
      const activeIds=(as||[]).filter((a:any)=>a.status==="active").map((a:any)=>a.athlete_user_id);
      const profileResult=activeIds.length?await c.from("profiles").select("id,full_name,email,avatar_url").in("id",activeIds):{data:[] as any[],error:null};
      if(profileResult.error){setLoadError("Player names could not be loaded.");setLoading(false);return}
      setPlayers(profileResult.data||[]);setAssignments(as||[]);setTeams([]);setTeamMembers([]);setLoading(false);return;
    }
    setOrgId(me.organization_id);
    setViewerRole(String(me.role||""));
    const [membersResult, assignmentResult, teamsResult] = await Promise.all([
      c
        .from("organization_members")
        .select("user_id,role,status")
        .eq("organization_id", me.organization_id)
        .eq("status", "active"),
      c
        .from("athlete_advisor_assignments")
        .select(
          "id,athlete_user_id,advisor_user_id,status,invited_at,responded_at",
        )
        .eq("organization_id", me.organization_id)
        .eq("advisor_user_id", user.id),
      c.from("teams").select("id,name,age_group,sort_order").eq("organization_id",me.organization_id).is("archived_at",null).order("sort_order"),
    ]);
    if (membersResult.error || assignmentResult.error || teamsResult.error) {
      setLoadError(
        "The organization roster or your player assignments could not be loaded.",
      );
      setLoading(false);
      return;
    }
    const members = membersResult.data || [];
    const as = assignmentResult.data || [];
    const athleteIds = (members || [])
      .filter((m: any) => m.role === "athlete")
      .map((m: any) => String(m.user_id));
    const profileResult = athleteIds.length
      ? await c
          .from("profiles")
          .select("id,full_name,email,avatar_url")
          .in("id", athleteIds)
      : { data: [] as any[], error: null };
    if (profileResult.error) {
      setLoadError("Player names and email addresses could not be loaded.");
      setLoading(false);
      return;
    }
    const profiles = profileResult.data || [];
    const teamResult=athleteIds.length?await c.from("team_members").select("team_id,user_id").in("user_id",athleteIds):{data:[] as any[],error:null};
    if(teamResult.error){setLoadError("Player team assignments could not be loaded.");setLoading(false);return}
    if(me.role==="advisor"||activeView==="advisor"){try{const approved=as.filter((x:any)=>x.status==="active").map((x:any)=>String(x.athlete_user_id));const scoped=await loadAdvisorTeamScope(c,user.id,me.preview&&me.previewAthleteId?[String(me.previewAthleteId)]:approved,me.organization_id,Boolean(me.preview));setAdvisorFilterTeams(scoped.teams);setTeamMembers([...teamResult.data||[],...scoped.members]);}catch{setLoadError("Your team filters could not be verified.");setLoading(false);return}}else setTeamMembers(teamResult.data||[]);
    setTeams(teamsResult.data||[]);
    setPlayers(
      (profiles || []).sort((a: any, b: any) =>
        text(a.full_name || a.email).localeCompare(
          text(b.full_name || b.email),
        ),
      ),
    );
    setAssignments(as || []);
    setLoading(false);
  }
  const byAthlete = useMemo(
    () => new Map(assignments.map((a) => [String(a.athlete_user_id), a])),
    [assignments],
  );
  const teamAthleteIds=useMemo(()=>selectedTeam==="all"?null:new Set(players.filter(p=>matchesTeamFilter(selectedTeam,teamMembers.filter(m=>String(m.user_id)===String(p.id)).map(m=>String(m.team_id)))).map(p=>String(p.id))),[teamMembers,selectedTeam,players]);
  const scopedPlayers=players.filter((p:any)=>!teamAthleteIds||teamAthleteIds.has(String(p.id)));
  const filtered = scopedPlayers.filter(p =>
    matchesAccessFilter(byAthlete.get(String(p.id))?.status || "none",accessFilter) &&
    (!search.trim() || [p.full_name,p.email].filter(Boolean).join(" ").toLowerCase().includes(search.trim().toLowerCase()))
  ).sort((a,b)=>statusRank(byAthlete.get(String(a.id))?.status||"none")-statusRank(byAthlete.get(String(b.id))?.status||"none")||text(a.full_name||a.email).localeCompare(text(b.full_name||b.email)));
  const teamNames=(id:string)=>teams.filter(t=>teamMembers.some(m=>String(m.team_id)===String(t.id)&&String(m.user_id)===id)).map(t=>String(t.name)).join(" · ");
  async function requestByEmail(){
    const email=inviteEmail.trim();
    if(!email||previewReadOnly||mutationLock.current)return;
    mutationLock.current=true;setBusy("email");setEmailError("");setMessage("");
    try{
      const {error}=await c.rpc('request_advisor_access_by_email',{target_email:email});
      if(error){setEmailError(error.message);return}
      setMessage("Access request sent.");setInviteEmail("");setRequestOpen(false);await load();
    }catch(e:any){setEmailError(e?.message||"The request could not be sent. Please try again.")}
    finally{mutationLock.current=false;setBusy("")}
  }
  async function requestAccess(athleteId: string) {
    if (!viewerId || !orgId || previewReadOnly || mutationLock.current || !players.some(p=>String(p.id)===athleteId)) return;
    const currentStatus=byAthlete.get(athleteId)?.status;
    if(currentStatus==="active"||currentStatus==="pending")return;
    mutationLock.current=true;
    setBusy(athleteId);
    setMessage("");
    const existing = byAthlete.get(athleteId);
    let error: any = null;
    if (existing) {
      const r = await c
        .from("athlete_advisor_assignments")
        .update({
          status: "pending",
          invited_at: new Date().toISOString(),
          responded_at: null,
          organization_id: orgId,
        })
        .eq("id", existing.id).eq("status",existing.status).select("id");
      error = r.error || (!r.data?.length ? {message:"Access status changed. Refresh and try again."} : null);
    } else {
      const r = await c.from("athlete_advisor_assignments").insert({
        athlete_user_id: athleteId,
        advisor_user_id: viewerId,
        organization_id: orgId,
        status: "pending",
        relationship_type: "Recruiting Advisor",
      });
      error = r.error;
    }
    if (error) {
      setMessage(error.message);
    } else {
      setMessage(
        "Access request sent.",
      );
      await load();
    }
    mutationLock.current=false;setBusy("");
  }
  async function cancelRequest(athleteId: string) {
    const existing = byAthlete.get(athleteId);
    if (!existing || existing.status!=="pending" || previewReadOnly || mutationLock.current) return;
    mutationLock.current=true;setBusy(athleteId);
    setMessage("");
    const { error,data } = await c
      .from("athlete_advisor_assignments")
      .update({ status: "revoked", responded_at: new Date().toISOString() })
      .eq("id", existing.id).eq("status","pending").select("id");
    if (error || !data?.length) setMessage(error?.message||"Access status changed. Refresh and try again.");
    else {
      setMessage("Request cancelled.");
      await load();
    }
    mutationLock.current=false;setBusy("");
  }
  const counts = {
    active: scopedPlayers.filter((p:any)=>byAthlete.get(String(p.id))?.status==="active").length,
    pending: scopedPlayers.filter((p:any)=>byAthlete.get(String(p.id))?.status==="pending").length,
    available: scopedPlayers.filter(
      (p) =>
        !["active", "pending"].includes(byAthlete.get(String(p.id))?.status),
    ).length,
  };
  if (!loading && teamAdminMode) return <AppShell><div className="max-w-6xl mx-auto px-4 sm:px-5 md:px-8 py-5 sm:py-6"><TeamAdminPlayerAccess/></div></AppShell>;
  if (!loading && viewerRole==="admin") return <AppShell><div className="max-w-6xl mx-auto px-4 sm:px-5 md:px-8 py-5 sm:py-6"><OwnerAdminPlayerAccess/></div></AppShell>;
  const filters:{value:AccessFilter;label:string;count:number}[]=[
    {value:"all",label:"All Players",count:scopedPlayers.length},
    {value:"active",label:"Approved",count:counts.active},
    {value:"pending",label:"Pending",count:counts.pending},
    {value:"available",label:"Available",count:counts.available},
  ];
  return (
    <AppShell>
      <div className="max-w-6xl mx-auto px-4 sm:px-5 md:px-8 py-5 sm:py-6">
        <PageHeader title="Access" subtitle="Manage access to your athletes." action={!previewReadOnly&&!loading&&!loadError&&viewerId?<button type="button" className="btn btn-red" disabled={Boolean(busy)} onClick={openRequest}><UserPlus size={17}/>Request Access</button>:undefined}/>
        {!previewReadOnly&&<nav aria-label="Access views" className="flex gap-5 border-b mb-4 text-sm font-semibold"><Link href="/advisors/access" aria-current="page" className="border-b-2 border-red-600 text-red-700 py-2">Athlete Access</Link><Link href="/access-requests" className="py-2 text-slate-600 hover:text-red-700">Organization Access</Link></nav>}
        {loadError ? (
          <div role="alert" className="card border-red-200 bg-red-50 p-5">
            <div className="font-black">Player access could not be loaded</div>
            <p className="mt-1 text-sm text-red-700">{loadError}</p>
            <button className="btn mt-3" onClick={load}>Try Again</button>
          </div>
        ) : loading ? (
          <div className="card p-10 text-center muted">Loading players...</div>
        ) : (
          <>
            {previewReadOnly&&<div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">Preview mode is read-only.</div>}
            {message&&<div role="status" className="mb-4 text-sm font-semibold">{message}</div>}
            <section className="card overflow-hidden">
              <div className="px-4 sm:px-5 pt-4 space-y-3">
                <h2 className="font-black text-lg">{independent?"My Athletes":"Players in Your Organization"}</h2>
                <div className="flex flex-col sm:flex-row gap-2">
                  <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border px-3 focus-within:ring-2 focus-within:ring-red-200"><Search size={16} className="shrink-0 text-slate-500"/><input className="min-w-0 w-full bg-transparent py-2.5 text-sm outline-none" aria-label="Search players" placeholder="Search players..." value={search} onChange={e=>setSearch(e.target.value)}/></label>
                  {!independent&&teams.length>0&&<select aria-label="Filter by team" className="input sm:!w-auto sm:min-w-[180px] sm:max-w-[260px]" value={selectedTeam} onChange={e=>setSelectedTeam(e.target.value)}><option value="all">All Teams</option>{players.some(p=>!teamMembers.some(m=>String(m.user_id)===String(p.id)))&&<option value={UNASSIGNED_TEAM}>Unassigned</option>}{(advisorFilterTeams??teams).map(t=><option key={t.id} value={String(t.id)}>{t.name}{t.age_group?` · ${t.age_group}`:""}</option>)}</select>}
                </div>
                <div aria-label="Access status filters" className="flex flex-wrap gap-x-5 gap-y-0">
                  {filters.filter(f=>!independent||f.value==="all"||f.value==="active").map(f=><button key={f.value} type="button" aria-pressed={accessFilter===f.value} onClick={()=>setAccessFilter(f.value)} className={"border-b-2 py-2.5 text-sm font-semibold "+(accessFilter===f.value?"border-red-600 text-red-700":"border-transparent text-slate-600 hover:text-slate-900")}>{f.label} ({f.count})</button>)}
                </div>
              </div>
              <div className="overflow-x-auto border-t border-slate-200">
                <table className={`w-full table-fixed min-w-[520px] text-left text-sm ${independent?"":"md:min-w-[720px]"}`}>
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr><th scope="col" className={`w-[42%] px-4 sm:px-5 py-3 ${independent?"":"md:w-[32%]"}`}>Player</th>{!independent&&<th scope="col" className="hidden md:table-cell md:w-[22%] px-3 py-3">Team</th>}<th scope="col" className={`w-[28%] px-3 py-3 ${independent?"":"md:w-[19%]"}`}>Access Status</th><th scope="col" className={`w-[30%] pl-3 pr-4 sm:pr-5 py-3 text-left ${independent?"":"md:w-[27%]"}`}>Action</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map(p=>{
                      const status=byAthlete.get(String(p.id))?.status||"none",name=p.full_name||p.email||"Player",team=teamNames(String(p.id));
                      return <tr key={p.id} className="hover:bg-slate-50/60">
                        <td className="px-4 sm:px-5 py-4 align-middle"><div className="flex items-center gap-3 min-w-0"><AthleteAvatar name={name} src={p.avatar_url||null}/><div className="min-w-0">{status==="active"?<Link href={`/players/${p.id}`} className="font-bold break-words hover:text-red-700">{name}</Link>:<span className="font-bold break-words">{name}</span>}{!independent&&team&&<div className="md:hidden mt-1 text-xs text-slate-500 break-words">{team}</div>}</div></div></td>
                        {!independent&&<td className="hidden md:table-cell px-3 py-4 align-middle break-words text-slate-600">{team||"—"}</td>}
                        <td className="px-3 py-4 align-middle"><Status status={status}/></td>
                        <td className="pl-3 pr-4 sm:pr-5 py-4 align-middle text-left whitespace-nowrap">
                          {status==="active"?<Link href={`/players/${p.id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-700 hover:underline">Player 360° <ArrowRight size={14}/></Link>:previewReadOnly?null:status==="pending"?<button type="button" disabled={Boolean(busy)} onClick={()=>cancelRequest(String(p.id))} className="text-sm font-semibold text-slate-600 hover:underline disabled:opacity-50">{busy===p.id?"Working...":"Cancel Request"}</button>:!independent?<button type="button" disabled={Boolean(busy)} onClick={()=>requestAccess(String(p.id))} className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-700 hover:underline disabled:opacity-50">{busy===p.id?"Sending...":status==="declined"||status==="revoked"?"Request Again":"Request Access"}<ArrowRight size={14}/></button>:null}
                        </td>
                      </tr>
                    })}
                  </tbody>
                </table>
              </div>
              {!filtered.length&&<div className="py-14 text-center text-sm text-slate-600"><Users size={25} className="mx-auto mb-2 text-slate-400"/>{search.trim()?"No matching players.":accessFilter==="pending"?"No pending requests.":accessFilter==="active"?"No approved players.":accessFilter==="available"?"No players available to request.":independent?"No active athlete connections yet.":"No players found."}</div>}
              <div className="border-t border-slate-100 px-4 sm:px-5 py-3 text-xs text-slate-500">{filtered.length} of {scopedPlayers.length} players</div>
            </section>
          </>
        )}
        <dialog ref={requestDialog} aria-labelledby="request-access-title" onCancel={e=>{e.preventDefault();closeRequest()}} onClick={e=>{if(e.target===e.currentTarget)closeRequest()}} className="m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-md overflow-auto rounded-2xl border bg-white p-0 shadow-xl backdrop:bg-slate-950/55">
          <form className="p-5 space-y-4" onSubmit={e=>{e.preventDefault();void requestByEmail()}}>
            <div className="flex items-center justify-between gap-2"><h2 id="request-access-title" className="text-lg font-black">Request Access</h2><button type="button" className="btn !p-2" aria-label="Close request" disabled={Boolean(busy)} onClick={closeRequest}><X size={17}/></button></div>
            <div><label htmlFor="athlete-access-email" className="block text-sm font-semibold mb-1.5">Athlete's email address</label><input id="athlete-access-email" className="input" type="email" required placeholder="athlete@email.com" value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)} autoFocus/><p className="mt-2 text-xs text-slate-600">The athlete must approve your request.</p></div>
            {emailError&&<p role="alert" className="text-sm text-red-700">{emailError}</p>}
            <div className="flex justify-end gap-2 border-t pt-4"><button type="button" className="btn" disabled={Boolean(busy)} onClick={closeRequest}>Cancel</button><button type="submit" className="btn btn-red" disabled={Boolean(busy)||!inviteEmail.trim()}><UserPlus size={16}/>{busy==="email"?"Sending...":"Request Access"}</button></div>
          </form>
        </dialog>
      </div>
    </AppShell>
  );
}
function Status({status}:{status:string}){
  const item=status==="active"?{label:"Approved",icon:CheckCircle2,color:"text-green-700"}:status==="pending"?{label:"Pending Approval",icon:Clock3,color:"text-amber-800"}:status==="declined"?{label:"Previously declined",icon:CircleMinus,color:"text-slate-600"}:status==="revoked"?{label:"Inactive",icon:CircleMinus,color:"text-slate-600"}:{label:"Not connected",icon:Circle,color:"text-slate-500"};
  const Icon=item.icon;
  return <span className={"inline-flex items-center gap-1.5 text-xs font-semibold "+item.color}><Icon size={14} className="shrink-0" aria-hidden="true"/>{item.label}</span>;
}
