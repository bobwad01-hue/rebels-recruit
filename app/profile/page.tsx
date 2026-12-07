"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import QuestionnaireDetailsFields from "@/components/QuestionnaireDetailsFields";
import {detailsFrom,detailPayload,profileNameParts,profileDisplayName,type Details} from "@/lib/quickfill";
import AppShell from "@/components/AppShell";
import PlayerPhotoUpload from "@/components/PlayerPhotoUpload";
import PageHeader from "@/components/PageHeader";
import ProfileWorkspaceHeader from "@/components/ProfileWorkspaceHeader";
import { PageFrame, StatePanel } from "@/components/ProductUI";
import { createClient } from "@/lib/supabase-browser";
import { DEFAULT_TIMEZONE, US_TIMEZONES } from "@/lib/us-timezones";

function formatProfilePhone(value:string){const digits=value.replace(/\D/g,"");return /^\s*[\d(). -]+\s*$/.test(value)&&digits.length===10?digits.slice(0,3)+"-"+digits.slice(3,6)+"-"+digits.slice(6):value;}
const SOFTBALL_POSITIONS = ["P", "C", "1B", "2B", "3B", "SS", "OF", "LF", "CF", "RF", "UTL"];
const organizationLabel = (m: any) => {
  const o = Array.isArray(m?.organizations) ? m.organizations[0] : m?.organizations;
  return [o?.name, o?.branch_name, [o?.city, o?.state].filter(Boolean).join(", ")]
    .filter(Boolean)
    .join(" · ");
};

export default function Profile() {
  const [firstName,setFirstName]=useState("");
  const [lastName,setLastName]=useState("");
  const originalName=useRef({full:"",parts:{first:"",last:""}});
  const name=profileDisplayName(firstName,lastName,originalName.current.full,originalName.current.parts);
  const [userId, setUserId] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [classYear, setClassYear] = useState("");
  const [jerseyNumber, setJerseyNumber] = useState("");
  const [school, setSchool] = useState("");
  const [positions, setPositions] = useState<string[]>([]);
  const [gpa, setGpa] = useState("");
  const [homeCity, setHomeCity] = useState("");
  const [state, setState] = useState("");
  const [homeZip, setHomeZip] = useState("");
  const [majors, setMajors] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [teamId, setTeamId] = useState("");
  const [organizations, setOrganizations] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [timezone, setTimezone] = useState(DEFAULT_TIMEZONE);
  const [isOnboarding, setIsOnboarding] = useState(false);
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [dirty,setDirty]=useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [xTwitter, setXTwitter] = useState("");
  const [sportsRecruitsUrl, setSportsRecruitsUrl] = useState("");
  const [travelTeamCoachName, setTravelTeamCoachName] = useState("");
  const [travelTeamCoachPhone, setTravelTeamCoachPhone] = useState("");
  const [travelTeamCoachEmail, setTravelTeamCoachEmail] = useState("");
  const [highSchoolCity, setHighSchoolCity] = useState("");
  const [highSchoolState, setHighSchoolState] = useState("");
  const [highSchoolCoachName, setHighSchoolCoachName] = useState("");
  const [highSchoolCoachPhone, setHighSchoolCoachPhone] = useState("");
  const [highSchoolCoachEmail, setHighSchoolCoachEmail] = useState("");
  const [throws, setThrows] = useState("");
  const [bats, setBats] = useState("");
  const [slaps, setSlaps] = useState(false);
  const [ncaaNumber, setNcaaNumber] = useState("");
  const [draftReady, setDraftReady] = useState(false);
  const [details,setDetails]=useState<Details>(detailsFrom(null));const saveLock=useRef(false);

  useEffect(() => {
    (async () => {
      const c = createClient();
      const { data: { user }, error: authError } = await c.auth.getUser();
      if (authError || !user) {
        setLoadError("Your profile could not be loaded. Please try again.");
        setLoading(false);
        return;
      }
      setEmail(user.email || "");
      setUserId(user.id);
      const [profileResult, athleteResult, teamResponse, signatureResponse,detailsResult] = await Promise.all([
        c.from("profiles").select("full_name,phone,timezone,profile_completed_at,avatar_url").eq("id", user.id).single(),
        c.from("athlete_profiles").select("*").eq("user_id", user.id).maybeSingle(),
        fetch("/api/profile/team"),
        fetch("/api/profile/email-signature"),
        c.from("athlete_questionnaire_details").select("*").eq("user_id",user.id).maybeSingle(),
      ]);
      if (profileResult.error || athleteResult.error || detailsResult.error || !teamResponse.ok || !signatureResponse.ok) {
        setLoadError("Your complete profile could not be loaded. No changes have been made. Please try again.");
        setLoading(false);
        return;
      }
      const p = profileResult.data;
      const a = athleteResult.data;setDetails(detailsFrom(detailsResult.data));
      const teamRes = (await teamResponse.json()) as { organizations?: any[]; teams?: any[]; currentOrganizationId?: string; currentTeamId?: string; error?: string };
      const sigRes = (await signatureResponse.json()) as { signature?: Record<string, any> };
      const fullName=p?.full_name||"";
      const parts=profileNameParts(fullName,detailsResult.data);
      originalName.current={full:fullName,parts};
      setFirstName(parts.first);setLastName(parts.last);
      setAvatarUrl(p?.avatar_url || "");
      setPhone(formatProfilePhone(p?.phone || ""));
      setTimezone(p?.timezone || DEFAULT_TIMEZONE);
      setIsOnboarding(!p?.profile_completed_at);
      setClassYear(a?.class_year?.toString() || "");
      setJerseyNumber(a?.jersey_number?.toString() || "");
      setSchool(a?.school_name || "");
      setPositions(Array.isArray(a?.positions) ? a.positions : []);
      setGpa(a?.gpa?.toString() || "");
      setHomeCity(a?.home_city || "");
      setState(a?.primary_state || "");
      setHomeZip(a?.home_zip || "");
      setMajors((a?.interested_majors || []).join(", "));

      const availableOrganizations = (teamRes.organizations || []).filter((m: any) => m.status === "active");
      const availableTeams = teamRes.teams || [];
      setOrganizations(availableOrganizations);
      setTeams(availableTeams);
      const initialOrganizationId = teamRes.currentOrganizationId || (availableOrganizations.length === 1 ? availableOrganizations[0].organization_id : "");
      setOrganizationId(initialOrganizationId);
      const initialTeamOptions = availableTeams.filter((t: any) => t.organization_id === initialOrganizationId);
      setTeamId(teamRes.currentTeamId || (initialTeamOptions.length === 1 ? initialTeamOptions[0].id : ""));
      if (teamRes.error) setMsg(teamRes.error);

      const s = sigRes.signature || {};
      setXTwitter(s.xTwitter || "");
      setSportsRecruitsUrl(s.sportsRecruitsUrl || "");
      setTravelTeamCoachName(s.travelTeamCoachName || "");
      setTravelTeamCoachPhone(formatProfilePhone(s.travelTeamCoachPhone || ""));
      setTravelTeamCoachEmail(s.travelTeamCoachEmail || "");
      setHighSchoolCity(s.highSchoolCity || "");
      setHighSchoolState(s.highSchoolState || "");
      setHighSchoolCoachName(s.highSchoolCoachName || "");
      setHighSchoolCoachPhone(formatProfilePhone(s.highSchoolCoachPhone || ""));
      setHighSchoolCoachEmail(s.highSchoolCoachEmail || "");
      setNcaaNumber(s.ncaaNumber || "");
      const m = String(s.throwBat || "").match(/^([RL])\/([RL])/i);
      if (m) {
        setThrows(m[1].toUpperCase());
        setBats(m[2].toUpperCase());
        setSlaps(/slap/i.test(s.throwBat));
      }
      try {
        const raw = window.localStorage.getItem(`rr-profile-draft:${user.id}`);
        if (raw) {
          const d = JSON.parse(raw);
          if(typeof d.firstName==="string"&&typeof d.lastName==="string"){setFirstName(d.firstName);setLastName(d.lastName)}else if(typeof d.name==="string"&&d.name.trim()!==fullName.trim()){const parts=profileNameParts(d.name,detailsResult.data);setFirstName(parts.first);setLastName(parts.last);} if (d.phone !== undefined) setPhone(formatProfilePhone(String(d.phone||"")));
          if (d.classYear !== undefined) setClassYear(d.classYear); if (d.jerseyNumber !== undefined) setJerseyNumber(d.jerseyNumber);
          if (d.school !== undefined) setSchool(d.school); if (Array.isArray(d.positions)) setPositions(d.positions);
          if (d.gpa !== undefined) setGpa(d.gpa); if (d.homeCity !== undefined) setHomeCity(d.homeCity); if (d.state !== undefined) setState(d.state);
          if (d.homeZip !== undefined) setHomeZip(d.homeZip); if (d.majors !== undefined) setMajors(d.majors); if (d.timezone !== undefined) setTimezone(d.timezone);
          if (d.xTwitter !== undefined) setXTwitter(d.xTwitter); if (d.sportsRecruitsUrl !== undefined) setSportsRecruitsUrl(d.sportsRecruitsUrl);
          if (d.travelTeamCoachName !== undefined) setTravelTeamCoachName(d.travelTeamCoachName); if (d.travelTeamCoachPhone !== undefined) setTravelTeamCoachPhone(formatProfilePhone(String(d.travelTeamCoachPhone||""))); if (d.travelTeamCoachEmail !== undefined) setTravelTeamCoachEmail(d.travelTeamCoachEmail);
          if (d.highSchoolCity !== undefined) setHighSchoolCity(d.highSchoolCity); if (d.highSchoolState !== undefined) setHighSchoolState(d.highSchoolState); if (d.highSchoolCoachName !== undefined) setHighSchoolCoachName(d.highSchoolCoachName);
          if (d.highSchoolCoachPhone !== undefined) setHighSchoolCoachPhone(formatProfilePhone(String(d.highSchoolCoachPhone||""))); if (d.highSchoolCoachEmail !== undefined) setHighSchoolCoachEmail(d.highSchoolCoachEmail);
          if (d.throws !== undefined) setThrows(d.throws); if (d.bats !== undefined) setBats(d.bats); if (d.slaps !== undefined) setSlaps(!!d.slaps); if (d.ncaaNumber !== undefined) setNcaaNumber(d.ncaaNumber);
        }
      } catch {}
      setDraftReady(true);
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    if (!draftReady || !userId || (!dirty&&!isOnboarding)) return;
    const draft = {name,firstName,lastName,phone,classYear,jerseyNumber,school,positions,gpa,homeCity,state,homeZip,majors,timezone,xTwitter,sportsRecruitsUrl,travelTeamCoachName,travelTeamCoachPhone,travelTeamCoachEmail,highSchoolCity,highSchoolState,highSchoolCoachName,highSchoolCoachPhone,highSchoolCoachEmail,throws,bats,slaps,ncaaNumber};
    try{window.localStorage.setItem(`rr-profile-draft:${userId}`, JSON.stringify(draft))}catch{}
  }, [draftReady,userId,dirty,isOnboarding,name,firstName,lastName,phone,classYear,jerseyNumber,school,positions,gpa,homeCity,state,homeZip,majors,timezone,xTwitter,sportsRecruitsUrl,travelTeamCoachName,travelTeamCoachPhone,travelTeamCoachEmail,highSchoolCity,highSchoolState,highSchoolCoachName,highSchoolCoachPhone,highSchoolCoachEmail,throws,bats,slaps,ncaaNumber]);

  const teamOptions = useMemo(() => teams.filter((t: any) => t.organization_id === organizationId), [teams, organizationId]);
  const selectedTeam = teams.find((t: any) => t.id === teamId);

  function chooseOrganization(nextOrganizationId: string) {
    setOrganizationId(nextOrganizationId);
    const nextTeams = teams.filter((t: any) => t.organization_id === nextOrganizationId);
    setTeamId(nextTeams.length === 1 ? nextTeams[0].id : "");
  }

  function togglePosition(p: string) {
    setDirty(true);
    setPositions((v) => (v.includes(p) ? v.filter((x) => x !== p) : [...v, p]));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if(saveLock.current)return;setMsg("");
    if (!firstName.trim() || !lastName.trim() || !phone.trim() || !classYear || !jerseyNumber.trim() || !school.trim() || !homeCity.trim() || !state.trim() || !homeZip.trim() || !positions.length || !timezone || !gpa || !majors.trim()) {
      setMsg("Please complete every required profile field before continuing.");
      return;
    }
    const nameChanged=firstName.trim()!==originalName.current.parts.first||lastName.trim()!==originalName.current.parts.last;
    const nextDetails={...details,first_name:nameChanged||!details.first_name?firstName.trim():details.first_name,last_name:nameChanged||!details.last_name?lastName.trim():details.last_name};
    let extra:ReturnType<typeof detailPayload>;try{extra=detailPayload(nextDetails)}catch(e){setMsg(e instanceof Error?e.message:"Check your optional answers.");return}
    if(!Number.isFinite(Number(gpa))||Number(gpa)<0||Number(gpa)>10){setMsg("Enter a valid GPA.");return}
    saveLock.current=true;setSaving(true);
    try{
    const c = createClient();
    const { data: { user } } = await c.auth.getUser();
    if(!user||user.id!==userId)throw Error("Your session has changed. Reload your profile.");
    const completedAt = new Date().toISOString();
    const throwBat = throws && bats ? `${throws}/${bats}${bats === "L" && slaps ? " (Slap)" : ""}` : "";
    const [p, a, tr, sr, extraResult] = await Promise.all([
      c.from("profiles").update({ full_name: name.trim(), phone: phone.trim(), timezone, profile_completed_at: completedAt }).eq("id", user?.id),
      c.from("athlete_profiles").upsert({ user_id: user?.id, class_year: Number(classYear), jersey_number: jerseyNumber.trim(), school_name: school.trim(), positions, gpa: Number(gpa), home_city: homeCity.trim(), primary_state: state.trim(), home_zip: homeZip.trim(), interested_majors: majors.split(",").map((x) => x.trim()).filter(Boolean) }, { onConflict: "user_id" }),
      organizationId && teamId ? fetch("/api/profile/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId, teamId }) }) : Promise.resolve(new Response(JSON.stringify({ok:true}),{status:200})),
      fetch("/api/profile/email-signature", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId, xTwitter, sportsRecruitsUrl, travelTeamName: selectedTeam?.name || "", travelTeamCoachName, travelTeamCoachPhone, travelTeamCoachEmail, highSchoolCity, highSchoolState, highSchoolCoachName, highSchoolCoachPhone, highSchoolCoachEmail, throwBat, ncaaNumber }) }),
      c.from("athlete_questionnaire_details").upsert({user_id:user.id,...extra,updated_at:completedAt},{onConflict:"user_id"}),
    ]);
    setSaving(false);
    let teamError = "";
    let signatureError = "";
    try { if (!tr.ok) teamError = (await tr.json()).error || "Could not save organization and team."; } catch {}
    try { if (!sr.ok) signatureError = (await sr.json()).error || "Could not save recruiting contact information."; } catch {}
    if (p.error || a.error || extraResult.error || teamError || signatureError) {
      setMsg(p.error?.message || a.error?.message || extraResult.error?.message || teamError || signatureError || "Could not save profile.");
      return;
    }
    setDraftReady(true);if (user?.id)try{window.localStorage.removeItem(`rr-profile-draft:${user.id}`)}catch{}
    originalName.current={full:name.trim(),parts:{first:firstName.trim(),last:lastName.trim()}};setDetails(nextDetails);setMsg("Profile saved.");setDirty(false);
    if (isOnboarding) {
      // Team invitation signup already creates active membership before profile setup.
      // Only athletes without approved team access need the access-request screen.
      try {
        const membership = await fetch("/api/profile/team", { cache: "no-store" });
        if (!membership.ok) throw new Error("Could not verify team membership.");
        const access = (await membership.json()) as { hasActiveTeamAccess?: boolean };
        location.href = access.hasActiveTeamAccess ? "/dashboard" : "/access-requests";
      } catch {
        setMsg("Your profile was saved, but we could not verify your team access. Please refresh and try again.");
      }
    }
    }catch(e){setMsg(e instanceof Error?e.message:"Could not save all profile changes. Please retry.")}finally{saveLock.current=false;setSaving(false)}
  }

  return (
    <AppShell>
      <PageFrame size="5xl">
        {isOnboarding?<PageHeader title="Set Up Your Profile" subtitle="Complete your athlete profile so RLTNL Recruiting can personalize your experience."/>:<ProfileWorkspaceHeader active="profile" dirty={dirty} saving={saving}/>}
        {!isOnboarding&&<nav aria-label="Profile sections" className="mb-5 flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold text-slate-600">{[["profile-essentials","Personal"],["academic-information","Academics"],["athletic-information","Athletics"],["recruiting-contacts","Travel team"],["high-school-team","High school team"],["questionnaire-details","Links & eligibility"]].map(([id,label])=><a key={id} href={"#"+id} className="hover:text-red-700 hover:underline">{label}</a>)}</nav>}
        {loading && <StatePanel title="Loading profile" description="Loading your saved profile information..." />}
        {loadError && <StatePanel title="Profile could not be loaded" description={loadError} tone="error" action={<button className="btn" onClick={() => location.reload()}>Try Again</button>} />}
        {!loading && !loadError && (
          <form onSubmit={save} onChangeCapture={()=>setDirty(true)} className="space-y-5"><section id="profile-essentials" className="card p-5 sm:p-6 scroll-mt-28"><h2 className="font-black text-lg">Personal Information</h2><p className="muted text-sm mt-1 mb-4">Fields marked * are required. Optional questionnaire answers are private unless you choose to share them.</p><div className="grid md:grid-cols-2 gap-4"><div className="md:col-span-2">{userId&&<div className="mb-2 pb-4 border-b"><PlayerPhotoUpload athleteId={userId} name={name||"Player"} initialUrl={avatarUrl} onSaved={setAvatarUrl}/></div>}<p className="muted text-xs">Your photo appears throughout RLTNL Recruiting, including Player 360° and the Big Board.</p></div><label><b className="text-sm">First name *</b><input required autoComplete="given-name" maxLength={100} className="input mt-1" value={firstName} onChange={e=>setFirstName(e.target.value)}/></label><label><b className="text-sm">Last name *</b><input required autoComplete="family-name" maxLength={100} className="input mt-1" value={lastName} onChange={e=>setLastName(e.target.value)}/></label><label><b className="text-sm">Phone number *</b><input required className="input mt-1" type="tel" inputMode="tel" onBlur={e=>{const value=formatProfilePhone(e.target.value);if(value!==e.target.value){setPhone(value);setDirty(true)}}} value={phone} onChange={(e) => setPhone(e.target.value)} /></label>{!isOnboarding&&<><label><b className="text-sm">Email</b><input className="input mt-1 bg-slate-50" value={email} readOnly /></label></>}<label><b className="text-sm">Home city *</b><input required className="input mt-1" value={homeCity} onChange={(e) => setHomeCity(e.target.value)} /></label><label><b className="text-sm">Home state *</b><input required className="input mt-1" value={state} onChange={(e) => setState(e.target.value)} /></label><label><b className="text-sm">Home ZIP *</b><input required className="input mt-1" value={homeZip} onChange={(e) => setHomeZip(e.target.value.replace(/[^0-9-]/g, ""))} /></label><label><b className="text-sm">Time zone *</b><select required className="input mt-1" value={timezone} onChange={(e) => setTimezone(e.target.value)}>{US_TIMEZONES.map((z) => <option key={z.value} value={z.value}>{z.label}</option>)}</select></label></div></section><section id="academic-information" className="card p-5 sm:p-6 scroll-mt-28"><h2 className="font-black text-lg">Academic Information</h2><p className="muted text-sm mt-1 mb-4">Your GPA is used in recruiting summaries. Optional questionnaire GPA values are not automatically shared.</p><div className="grid md:grid-cols-2 gap-4"><label><b className="text-sm">Class year *</b><input required className="input mt-1" type="number" value={classYear} onChange={(e) => setClassYear(e.target.value)} /></label><label><b className="text-sm">High school *</b><input required className="input mt-1" value={school} onChange={(e) => setSchool(e.target.value)} /></label><label><b className="text-sm">GPA *</b><input required className="input mt-1" value={gpa} onChange={(e) => setGpa(e.target.value)} /></label>{!isOnboarding&&<><div className="self-end flex flex-wrap gap-2">{details.weighted_gpa!==''&&<button type="button" className="btn text-xs" onClick={()=>{setGpa(details.weighted_gpa);setDirty(true)}}>Use weighted GPA</button>}{details.unweighted_gpa!==''&&<button type="button" className="btn text-xs" onClick={()=>{setGpa(details.unweighted_gpa);setDirty(true)}}>Use unweighted GPA</button>}</div></>}{!isOnboarding&&<><div className="md:col-span-2 border-t pt-4"><p className="text-xs muted mb-3">Optional, private questionnaire answers. Enter the correct GPA scale; leave unknown scores blank.</p><div className="flex flex-wrap gap-2 mb-3">{gpa.trim()!==""&&Number.isFinite(Number(gpa))&&Number(gpa)>=0&&Number(gpa)<=10&&!details.weighted_gpa&&<button type="button" className="btn text-xs" onClick={()=>{setDetails(v=>({...v,weighted_gpa:gpa}));setDirty(true)}}>My GPA is weighted</button>}{gpa.trim()!==""&&Number.isFinite(Number(gpa))&&Number(gpa)>=0&&Number(gpa)<=4&&!details.unweighted_gpa&&<button type="button" className="btn text-xs" onClick={()=>{setDetails(v=>({...v,unweighted_gpa:gpa}));setDirty(true)}}>My GPA is unweighted</button>}</div><QuestionnaireDetailsFields group="Academics" keys={["weighted_gpa","unweighted_gpa"]} value={details} onChange={v=>{setDetails(v);setDirty(true)}}/></div></>}<label className="md:col-span-2"><b className="text-sm">Academic interests / possible majors *</b><input required className="input mt-1" value={majors} onChange={(e) => setMajors(e.target.value)} /></label>{!isOnboarding&&<div className="md:col-span-2"><QuestionnaireDetailsFields group="Academics" keys={["act_score","sat_score"]} value={details} onChange={v=>{setDetails(v);setDirty(true)}}/><p className="muted text-xs mt-2">Optional. Leave blank if you have not taken the test.</p></div>}</div></section><section id="athletic-information" className="card p-5 sm:p-6 scroll-mt-28"><h2 className="font-black text-lg">Athletic Information</h2><p className="muted text-sm mt-1 mb-4">Select your positions and put your primary position first.</p><div className="grid md:grid-cols-2 gap-4"><div className="md:col-span-2"><b className="text-sm">Positions *</b><div className="flex flex-wrap gap-2 mt-2">{SOFTBALL_POSITIONS.map((p) => <button key={p} type="button" onClick={() => togglePosition(p)} aria-pressed={positions.includes(p)} className={`min-h-11 rounded-lg border px-3 py-2 text-sm font-bold ${positions.includes(p) ? "bg-slate-950 text-white" : "bg-white"}`}>{p}</button>)}</div>{positions.length>0&&<label className="mt-3 block max-w-xs"><b className="text-sm">Primary position</b><select className="input mt-1" value={positions[0]} onChange={e=>setPositions(v=>[e.target.value,...v.filter(p=>p!==e.target.value)])}>{positions.map(p=><option key={p}>{p}</option>)}</select></label>}</div><label><b className="text-sm">Jersey number *</b><input required className="input mt-1" value={jerseyNumber} onChange={(e) => setJerseyNumber(e.target.value.replace(/^#/, ""))} /></label>{!isOnboarding&&<><label><b className="text-sm">Throws</b><select className="input mt-1" value={throws} onChange={(e) => setThrows(e.target.value)}><option value="">Select</option><option value="R">Right</option><option value="L">Left</option></select></label><label><b className="text-sm">Bats</b><select className="input mt-1" value={bats} onChange={(e) => setBats(e.target.value)}><option value="">Select</option><option value="R">Right</option><option value="L">Left</option></select>{bats === "L" && <span className="block mt-2 text-sm"><input type="checkbox" checked={slaps} onChange={(e) => setSlaps(e.target.checked)} /> Slap hitter</span>}</label><div className="md:col-span-2 border-t pt-4"><p className="text-xs muted mb-3">Optional, private questionnaire measurements.</p><QuestionnaireDetailsFields group="Athletic" value={details} onChange={v=>{setDetails(v);setDirty(true)}}/></div></>}</div></section><section id="recruiting-contacts" className="card p-5 sm:p-6 scroll-mt-28"><h2 className="font-black text-lg">Travel / Club Team</h2><p className="muted text-sm mt-1 mb-4">Organization and team are optional. You can recruit independently.</p><div className="grid md:grid-cols-2 gap-4"><label>
                  <b className="text-sm">Organization <span className="muted font-normal">(optional)</span></b>
                  <select className="input mt-1" value={organizationId} onChange={(e) => chooseOrganization(e.target.value)}>
                    <option value="">I’m recruiting independently</option>
                    {organizations.map((m: any) => <option key={m.organization_id} value={m.organization_id}>{organizationLabel(m)}</option>)}
                  </select>
                  <span className="muted text-xs mt-1 block">You can recruit independently or connect to an organization you have access to. <Link href="/organizations" className="font-bold underline">Manage organization access</Link></span>
                </label>
                <label>
                  <b className="text-sm">Team <span className="muted font-normal">(optional)</span></b>
                  <select className="input mt-1" value={teamId} onChange={(e) => setTeamId(e.target.value)} disabled={!organizationId || teamOptions.length === 0}>
                    <option value="">{!organizationId ? "Choose organization first" : teamOptions.length ? "Select team" : "No teams available"}</option>
                    {teamOptions.map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                  {organizationId && teamOptions.length === 0 && <span className="text-xs mt-1 block text-amber-700">No active teams are available for this organization. Manage organization access or ask an organization administrator to add you to a team.</span>}
                </label>{!isOnboarding&&<><label><b className="text-sm">Coach name</b><input className="input mt-1" value={travelTeamCoachName} onChange={(e) => setTravelTeamCoachName(e.target.value)} /></label><label><b className="text-sm">Coach phone</b><input className="input mt-1" type="tel" inputMode="tel" onBlur={e=>{const value=formatProfilePhone(e.target.value);if(value!==e.target.value){setTravelTeamCoachPhone(value);setDirty(true)}}} value={travelTeamCoachPhone} onChange={(e) => setTravelTeamCoachPhone(e.target.value)} /></label><label><b className="text-sm">Coach email</b><input className="input mt-1" type="email" value={travelTeamCoachEmail} onChange={(e) => setTravelTeamCoachEmail(e.target.value)} /></label></>}</div></section>{!isOnboarding&&<><section id="high-school-team" className="card p-5 sm:p-6 scroll-mt-28"><h2 className="font-black text-lg">High School Team</h2><p className="muted text-sm mt-1 mb-4">School and coach contact information used in recruiting emails and summaries.</p><div className="grid md:grid-cols-2 gap-4"><label><b className="text-sm">High school city</b><input className="input mt-1" value={highSchoolCity} onChange={(e) => setHighSchoolCity(e.target.value)} /></label><label><b className="text-sm">High school state</b><input className="input mt-1" value={highSchoolState} onChange={(e) => setHighSchoolState(e.target.value)} /></label><label><b className="text-sm">Coach name</b><input className="input mt-1" value={highSchoolCoachName} onChange={(e) => setHighSchoolCoachName(e.target.value)} /></label><label><b className="text-sm">Coach phone</b><input className="input mt-1" type="tel" inputMode="tel" onBlur={e=>{const value=formatProfilePhone(e.target.value);if(value!==e.target.value){setHighSchoolCoachPhone(value);setDirty(true)}}} value={highSchoolCoachPhone} onChange={(e) => setHighSchoolCoachPhone(e.target.value)} /></label><label><b className="text-sm">Coach email</b><input className="input mt-1" type="email" value={highSchoolCoachEmail} onChange={(e) => setHighSchoolCoachEmail(e.target.value)} /></label></div></section><section id="questionnaire-details" className="card p-5 sm:p-6 scroll-mt-28"><h2 className="font-black text-lg">Recruiting Links & Eligibility</h2><p className="muted text-sm mt-1 mb-4">Recruiting links and eligibility information. Optional private questionnaire fields remain private.</p><div className="grid md:grid-cols-2 gap-4"><label><b className="text-sm">X / Twitter</b><input className="input mt-1" value={xTwitter} onChange={(e) => setXTwitter(e.target.value)} /></label><label className="md:col-span-2"><b className="text-sm">SportsRecruits profile</b><input className="input mt-1" value={sportsRecruitsUrl} onChange={(e) => setSportsRecruitsUrl(e.target.value)} /></label><label><b className="text-sm">NCAA Eligibility Center number</b><input className="input mt-1" value={ncaaNumber} onChange={(e) => setNcaaNumber(e.target.value)} /></label><div className="md:col-span-2 border-t pt-4"><p className="text-xs muted mb-3">Optional, private questionnaire answers.</p><QuestionnaireDetailsFields group="Links & eligibility" value={details} onChange={v=>{setDetails(v);setDirty(true)}}/></div></div></section></>}<div className="sticky bottom-3 z-20 card p-4 flex flex-wrap items-center gap-3 shadow-lg"><div className="flex-1 min-w-[150px] text-sm" role="status">{msg?<span className={msg==="Profile saved."?"text-emerald-700 font-semibold":"text-red-700"}>{msg}</span>:<span className="muted">{dirty?"You have unsaved changes.":"Fields marked * are required."}</span>}</div><button className="btn btn-red w-full sm:w-auto" disabled={saving}>{saving?"Saving...":isOnboarding?"Save Profile & Continue":"Save Profile"}</button></div></form>
        )}
      </PageFrame>
    </AppShell>
  );
}
