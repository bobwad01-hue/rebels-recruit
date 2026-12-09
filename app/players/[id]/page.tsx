"use client";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {resolveParentView} from "@/lib/parent-context";
import AthleteContextBoundary from "@/components/AthleteContextBoundary";
import WorkspaceTabs from "@/components/WorkspaceTabs";
import {UserRound} from "lucide-react";
import SchoolFitPreferences from "@/components/SchoolFitPreferences";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  School,
  Target,
} from "lucide-react";
import RecruitingStagePill from "@/components/RecruitingStagePill";
import { CollegeLogo } from "@/components/RebelsRecruitUI";
import {fetchParentPlan,fetchParentEventRows,PARENT_FOCUS,recentDatedActivity} from "@/lib/parent-recruiting";
import {localCalendarDay} from "@/lib/recruiting-planning";
import AppShell from "@/components/AppShell";
import PlayerPhotoUpload from "@/components/PlayerPhotoUpload";
import PageHeader from "@/components/PageHeader";
import SmartNextMoves, {
  buildSmartNextMoves,
} from "@/components/SmartNextMoves";
import { createClient } from "@/lib/supabase-browser";
import { buildRecruitingIntelligence } from "@/lib/recruiting-intelligence";
import {offerTotals} from "@/lib/offer-review";
import { RECRUITING_JOURNEY, JOURNEY_ORDER, normalizeJourneyStage } from "@/lib/recruiting-journey";
import { addPreviewToHref, type OwnerPreview } from "@/lib/owner-preview";
const one = (v: any) => (Array.isArray(v) ? v[0] : v);
const fmt = (d: any) =>
  d
    ? new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString(
        "en-US",
        { month: "short", day: "numeric", year: "numeric" },
      )
    : "";
function Player360Content() {
  const { id } = useParams<{ id: string }>();
  const c = createClient();
  const [parentTab,setParentTab]=useState<"overview"|"profile"|"activity">("overview");
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [role, setRole] = useState(""),
    [player, setPlayer] = useState<any>(null),
    [fitProfile,setFitProfile]=useState<any>(null),[fitUnavailable,setFitUnavailable]=useState(false),
    [colleges, setColleges] = useState<any[]>([]),
    [coaches, setCoaches] = useState<any[]>([]),
    [interactions, setInteractions] = useState<any[]>([]),
    [reminders, setReminders] = useState<any[]>([]),
    [tasks, setTasks] = useState<any[]>([]),
    [offers, setOffers] = useState<any[]>([]),
    [offersUnavailable, setOffersUnavailable] = useState(false),
    [showAllWork, setShowAllWork] = useState(false),
    [events, setEvents] = useState<any[]>([]),
    [permissions, setPermissions] = useState<any>(null),
    [signatureProfile, setSignatureProfile] = useState<any>({}),
    [teamName, setTeamName] = useState(""),
    [preview, setPreview] = useState<OwnerPreview>({
      active: false,
      role: null,
      athleteId: null,
    }),
    [showConnections, setShowConnections] = useState(false),[parentPlan,setParentPlan]=useState<any>(null);
  useEffect(() => {
    (async () => {
      if (!id) return;
      const {
        data: { user },
      } = await c.auth.getUser();
      if (!user) {
        setError("Sign in required.");
        setLoading(false);
        return;
      }
      const { data: viewer } = await c
        .from("profiles")
        .select("app_role")
        .eq("id", user.id)
        .single();
      let r = viewer?.app_role || "athlete";
      const activeView=typeof window!=="undefined"?window.localStorage.getItem("rr-active-view"):null;
      if(activeView&&["admin","advisor","parent","athlete"].includes(activeView)){
        const {data:roleGrant}=await c.from("user_roles").select("role")
          .eq("user_id",user.id).eq("role",activeView).maybeSingle();
        if(roleGrant)r=activeView;
      }
      const sp =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search)
            : new URLSearchParams(),
        pr = sp.get("previewRole"),
        pa = sp.get("previewAthlete");
      if(pr==="parent"&&pa===id){const parentPreview=await resolveParentView(c,id);if(parentPreview?.preview){const url=new URL(window.location.href);url.pathname="/parent";url.searchParams.set("athlete",id);url.searchParams.set("view",url.hash==="#recruiting-intelligence"||url.hash==="#active-schools"?"overview":url.hash==="#next-moves"?"next":"profile");url.hash="";window.location.replace(url.pathname+url.search);return;}}
      let verifiedPreview = false;
      if (
        r === "owner" &&
        ["athlete", "parent", "advisor"].includes(String(pr)) &&
        pa === id
      ) {
        const { data: memberships } = await c
          .from("organization_members")
          .select("organization_id,role")
          .eq("user_id", user.id)
          .eq("status", "active")
          .limit(10);
        const m = (memberships || []).find((x: any) => x.role === "owner");
        if (m?.role === "owner") {
          const { data: t } = await c
            .from("organization_members")
            .select("user_id")
            .eq("organization_id", m.organization_id)
            .eq("user_id", id)
            .eq("role", "athlete")
            .eq("status", "active")
            .maybeSingle();
          if (t) {
            r = String(pr);
            verifiedPreview = true;
            setPreview({ active: true, role: pr as any, athleteId: id });
            if (r === "parent")
              setPermissions({
                view_discovery: true,
                view_connections: true,
                view_activity: true,
                view_events: true,
                view_fit: true,
                view_progress: true,
                view_videos: true,
                view_game_plan: true,
              });
          }
        }
      }
      setRole(r);
      if (r === "athlete" && user.id !== id && viewer?.app_role !== "owner") {
        setError("You do not have access to this player.");
        setLoading(false);
        return;
      }
      if (r === "parent" && viewer?.app_role !== "owner") {
        const { data: a } = await c
          .from("parent_guardian_access")
          .select("status")
          .eq("parent_user_id", user.id)
          .eq("athlete_user_id", id)
          .eq("status", "active")
          .maybeSingle();
        if (!a) {
          setError(
            "This athlete has not granted active Parent / Guardian access.",
          );
          setLoading(false);
          return;
        }
        // Full Parent access depends on the active connection, never legacy section flags.
        setPermissions({});
        const url=new URL(window.location.href);url.pathname="/parent";url.searchParams.set("athlete",id);url.searchParams.set("view",url.hash==="#recruiting-intelligence"||url.hash==="#active-schools"?"overview":url.hash==="#next-moves"?"next":"profile");url.hash="";window.location.replace(url.pathname+url.search);return;
      }
      if(r==="advisor"&&!verifiedPreview){
        const {data:grants,error:grantError}=await c.from("athlete_advisor_assignments").select("athlete_user_id").eq("advisor_user_id",user.id).eq("athlete_user_id",id).eq("status","active").limit(1);
        if(grantError||!grants?.length){setError("This athlete has not granted active Advisor access.");setLoading(false);return;}
      }
      if(user.id!==id&&r!=="parent"){
        const {data:allowed,error:accessError}=await c.rpc("can_access_athlete",{a:id});
        if(accessError||!allowed){setError("You do not currently have access to this athlete's recruiting information.");setLoading(false);return;}
      }
      const [p, ap, cs, ch, int, re, ta, ae, sig, fit, offerResult] = await Promise.all([
        c
          .from("profiles")
          .select("id,full_name,email,avatar_url,profile_completed_at,timezone")
          .eq("id", id)
          .maybeSingle(),
        c.from("athlete_profiles").select("*").eq("user_id", id).maybeSingle(),
        c
          .from("athlete_colleges")
          .select(
            "id,college_id,status,archived_at,fit_rating,colleges(id,name,state,city,division,logo_url,website)",
          )
          .eq("athlete_user_id", id),
        c
          .from("athlete_coaches")
          .select(
            "id,coach_id,college_id,archived_at,last_contact_date,next_step,relationship_rating,colleges(id,name),college_coaches(id,first_name,last_name,title,email)",
          )
          .eq("athlete_user_id", id),
        c
          .from("interactions")
          .select(
            "id,college_id,coach_id,type,note,date,date_precision,created_at,initiated_by,source",
          )
          .eq("athlete_user_id", id)
          .order("date", { ascending: false, nullsFirst:false })
          .order("created_at",{ascending:false}).limit(["advisor","admin","owner"].includes(r)?500:200),
        c
          .from("reminders")
          .select(
            "id,title,due_date,status,colleges(id,name),college_coaches(id,first_name,last_name)",
          )
          .eq("athlete_user_id", id),
        c
          .from("advisor_tasks")
          .select("id,title,description,due_date,status,created_by_user_id,athlete_user_id")
          .eq("athlete_user_id", id),
        r==="parent"&&!verifiedPreview?fetchParentEventRows(id):c
          .from("athlete_events")
          .select(
            "id,status,events(id,name,date,type,location,colleges(id,name))",
          )
          .eq("athlete_user_id", id),
        fetch(`/api/profile/email-signature?athlete=${id}`,{cache:"no-store"}).then(async(r)=>({ok:r.ok,data:r.ok?await r.json():null})).catch(()=>({ok:false,data:null})),
        c.from("college_fit_profiles").select("completed_at,updated_at,academic_interests,divisions,school_sizes,settings,weather_preferences,campus_experience,city_access_preferences,competition_preferences,religious_affiliation_preferences,school_types,top_priorities,max_drive_minutes,distance_importance,max_annual_cost,cost_importance,athletic_aid_required,notes").eq("user_id", id).maybeSingle(),
        ["advisor","admin","owner"].includes(r) ? c.from("athlete_school_offers").select("college_id,status,decision_deadline,tuition_fees,housing_meals,other_costs,academic_aid,athletic_aid,other_grants,entry_method,annual_cost,combined_aid,quoted_balance,quote_basis,student_loans,work_study,cost_year,offer_type,deadline_kind,cost_scope,aid_conditions").eq("athlete_user_id",id) : Promise.resolve({data:[],error:null}),
      ]);
      const failures = [
        p.error && "player profile",
        ap.error && "athlete details",
        cs.error && "school relationships",
        ch.error && "coach relationships",
        int.error && "recruiting activity",
        re.error && "reminders",
        ta.error && "Next Steps",
        ae.error && "events",
      ].filter(Boolean);
      if (failures.length) {
        console.error("Player 360 load failed", {
          failures,
          errors: [p, ap, cs, ch, int, re, ta, ae]
            .map((result) => result.error?.message)
            .filter(Boolean),
        });
        setError(
          "Player 360 could not load " +
            failures.join(", ") +
            ". Refresh the page and try again.",
        );
        setLoading(false);
        return;
      }
      if (!p.data) {
        setError("Player access is not available.");
        setLoading(false);
        return;
      }
      setPlayer({ ...p.data, ...(ap.data || {}), fit_completed_at: fit.data?.completed_at || null });
      setFitProfile(fit.data||null);setFitUnavailable(!!fit.error);
      setSignatureProfile(sig?.data?.signature || {});
      if (ap.data?.primary_team_id) {
        const { data: teamRow } = await c.from("teams").select("name").eq("id", ap.data.primary_team_id).maybeSingle();
        setTeamName(teamRow?.name || sig?.data?.signature?.travelTeamName || "");
      } else setTeamName(sig?.data?.signature?.travelTeamName || "");
      if(r==="parent"){setParentPlan(await fetchParentPlan(id,pr==="parent"&&pa===id).catch(()=>null));}
      setColleges(cs.data || []);
      setCoaches((ch.data || []).filter(x=>!x.archived_at));
      const collegeMap = new Map(
        (cs.data || []).map((row: any) => [row.college_id, one(row.colleges)]),
      );
      const coachMap = new Map(
        (ch.data || []).map((row: any) => [
          one(row.college_coaches)?.id,
          one(row.college_coaches),
        ]),
      );
      setInteractions(
        (int.data || []).map((row: any) => ({
          ...row,
          colleges: collegeMap.get(row.college_id) || null,
          college_coaches: coachMap.get(row.coach_id) || null,
        })),
      );
      setReminders(re.data || []);
      setTasks(ta.data || []);
      setOffers(offerResult.data || []);setOffersUnavailable(Boolean(offerResult.error));
      setEvents(
        (ae.data || [])
          .map((x: any) => ({
            ...one(x.events),
            athlete_event_id: x.id,
            status: x.status,
            rsvp:x.status,
          }))
          .filter((x: any) => x.id),
      );
      setLoading(false);
    })();
  }, [id]);
  const staffView = ["advisor","admin","owner"].includes(role);
  const staffSchools = useMemo(()=>colleges.filter(x=>!x.archived_at&&!String(x.status||"").toLowerCase().includes("stop")),[colleges]);
  const staffCoaches = useMemo(()=>coaches.filter(x=>staffSchools.some(s=>s.college_id===x.college_id)),[coaches,staffSchools]);
  const intelligence = useMemo(
    () =>
      buildRecruitingIntelligence({
        colleges:staffView?staffSchools:colleges,
        coaches:staffView?staffCoaches:coaches,
        offers:staffView?offers:[],
        interactions,
        reminders,
        tasks,
        events,
        healthProfile:{classYear:player?.class_year||null,profileComplete:!!player?.profile_completed_at,fitComplete:!!player?.fit_completed_at},
      }),
    [colleges, coaches, interactions, reminders, tasks, events, staffView, staffSchools, staffCoaches, offers, player?.class_year, player?.profile_completed_at, player?.fit_completed_at],
  );
  const moves = useMemo(
    () => role==="parent"?(parentPlan?.moves||[]):buildSmartNextMoves({ tasks, coaches, colleges, events, interactions }),
    [role,parentPlan,tasks, coaches, colleges, events, interactions],
  );
  const advisorPriorities = useMemo(()=>buildSmartNextMoves({tasks:[],coaches:staffCoaches,colleges:staffSchools,events,interactions,offers,timezone:player?.timezone||"America/Chicago"}),[staffCoaches,staffSchools,events,interactions,offers,player?.timezone]);
  const parent = role === "parent",
    athleteView = role === "athlete",
    advisor = role === "advisor" || role === "owner" || role === "admin",
    can = (key: string) => !parent || permissions?.[key] !== false;
  const ph = (href: string) => addPreviewToHref(href, preview),
    athleteQuery = athleteView ? "" : `?athlete=${id}`;
  const parentHref = (href?: string) => {
    let h = href || "/parent/goals";
    if (parent) {
      if (h.startsWith("/offers")) h="/parent/offers?view=compare";
      else if (h.startsWith("/coaches/new")) h="/parent/connections";
      else if (h.startsWith("/game-plan")) h = "/parent/goals";
      else if (
        h === "/events" ||
        h.startsWith("/events?") ||
        h.startsWith("/events#") ||
        h.startsWith("/events/")
      )
        h = "/parent/events";
      else if (
        h === "/connections" ||
        h.startsWith("/connections?") ||
        h.startsWith("/connections#")
      )
        h = "/parent/connections";
      else if (
        h === "/discover" ||
        h.startsWith("/discover?") ||
        h.startsWith("/discover#")
      )
        h = `/parent/discover?athlete=${id}`;
      else if (h.startsWith("/coaches/") || h.startsWith("/colleges/")) {
        const u = new URL(h, "https://preview.local");
        u.searchParams.set("athlete", id);
        h = `${u.pathname}${u.search}${u.hash}`;
      }
    }
    if(parent&&h.startsWith("/parent/")){const u=new URL(h,"https://rltnl.com");u.searchParams.set("athlete",id);h=u.pathname+u.search+u.hash}
    return ph(h);
  };
  const staffHref = (href: string) => {
    let h = href;
    if (h.startsWith("/game-plan")) h = `/messages?tab=tasks&player=${id}`;
    else if (h === "/connections" || h.startsWith("/connections?"))
      h = `/advisors/connections?player=${id}`;
    else if (h === "/discover" || h.startsWith("/discover?"))
      h = `/advisors/discover?athlete=${id}`;
    else if (h.startsWith("/events/")) h = "/events";
    else if (h.startsWith("/coaches/") || h.startsWith("/colleges/")) {
      const u = new URL(h, "https://preview.local");
      u.searchParams.set("athlete", id);
      h = `${u.pathname}${u.search}${u.hash}`;
    }
    return ph(h);
  };
  const contextHref = (href: string) =>
    parent ? parentHref(href) : advisor ? staffHref(href) : ph(href);
  const metricHref = (label: string) =>
    label === "Recruiting Health"
      ? athleteView
        ? ph("/health")
        : advisor ? "#health-details" : "#recruiting-intelligence"
      : label === "Open Next Steps"
        ? parent
          ? parentHref("/parent/goals?view=next")
          : advisor
            ? `#next-moves`
            : ph("/game-plan#next-moves")
        : (label === "Upcoming Events" || label === "Planned Events")
          ? parent
            ? parentHref("/parent/events?view=mine#tracked-events")
            : advisor
              ? "#planned-events"
              : ph("/events")
          : parent
            ? parentHref("/parent/connections")
            : advisor
              ? (label==="Active Schools"||label==="Offer-Stage Schools"?"#active-schools":staffHref("/connections"))
              : ph("/connections");
  const currentColleges = (advisor?[...staffSchools]:colleges.filter((x) => !x.archived_at)).sort((a,b)=>parent?(parentPlan?.schoolRanks?.[a.id]||99999)-(parentPlan?.schoolRanks?.[b.id]||99999)||String(one(a.colleges)?.name).localeCompare(String(one(b.colleges)?.name)):advisor?JOURNEY_ORDER[normalizeJourneyStage(b.status)]-JOURNEY_ORDER[normalizeJourneyStage(a.status)]||String(one(a.colleges)?.name||"").localeCompare(String(one(b.colleges)?.name||"")):0),
    visibleConnections = showConnections
      ? currentColleges
      : currentColleges.slice(0, 5);
  const plannedEvents = events.filter(e=>e.status==="going"&&e.date>=localCalendarDay(player?.timezone||"America/Chicago")).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  const recentActivity = recentDatedActivity(interactions,5);
  const stageCounts=RECRUITING_JOURNEY.slice().reverse().map(stage=>({stage,count:currentColleges.filter(s=>normalizeJourneyStage(s.status)===stage).length})).filter(x=>x.count>0);
  const localToday=localCalendarDay(player?.timezone||"America/Chicago");
  const openWork=[...tasks.filter(t=>t.status!=="completed").map(t=>({...t,source:t.created_by_user_id===t.athlete_user_id?"Athlete-created Next Step":t.created_by_user_id?"Staff-assigned Next Step":"Saved Next Step"})),...reminders.filter(r=>["open","snoozed","overdue"].includes(r.status)).map(r=>({...r,source:"Athlete reminder"}))].sort((a,b)=>String(a.due_date||"9999").localeCompare(String(b.due_date||"9999"))||String(a.title||"").localeCompare(String(b.title||"")));
  const taskHref=ph(`/messages?tab=tasks&player=${id}`);
  // Advisor guidance is distinct from the athlete-facing assignment text.
  const advisorPriorityTitle=(m:any)=>{
    const coach=m.coach?.name||"this coach",school=m.college?.name||"this school";
    switch(m.kind){
      case "offer_review": return "Help evaluate the athlete's offers";
      case "offer_deadline": return "Review the athlete's decision deadline"+(m.college?.name?" for "+school:"");
      case "stale": return "Review the athlete's follow-up with "+coach;
      case "reply": return "Review the athlete's response needs"+(m.coach?.name?" for "+coach:"");
      case "introduction": return "Help the athlete plan an introduction to "+coach;
      case "missing_coach": return "Help the athlete identify a coach at "+school;
      case "event": return "Review the athlete's event preparation";
      case "event_followup": return "Review the athlete's post-event follow-through";
      case "task": return "Review the athlete's Next Step";
      case "advisor_request": return "Review the athlete's access request";
      default: return "Review the athlete's recruiting progress";
    }
  };
  const advisorPriorityDetail=(m:any)=>{
    if(m.kind==="offer_review")return String(m.detail).replace("Confirm financial terms, school fit and decision timelines.","Help the athlete confirm financial terms, school fit and decision timelines.");
    if(m.kind==="offer_deadline")return String(m.detail).replace("confirm the current status.","review the current status with the athlete.");
    if(m.kind==="missing_coach")return schoolStageDetail(m.detail)+" · No coach relationship recorded for this school.";
    if(m.kind==="reply")return (m.college?.name||"School")+" · Review the recorded coach contact with the athlete and determine whether a response is needed.";
    return m.detail;
  };
  const schoolStageDetail=(detail:string)=>String(detail||"").split(" · ")[0];
  const priorityHref=(m:any)=>m.kind==="offer_review"?"#active-schools":m.kind==="offer_deadline"?(m.college?.id?staffHref(`/colleges/${m.college.id}`):"#active-schools"):m.kind==="missing_coach"?"#active-schools":m.kind==="event"||m.kind==="event_followup"?"#planned-events":staffHref(m.href);
  const priorityAction=(m:any)=>m.kind==="offer_review"?"Review offer-stage schools":m.kind==="offer_deadline"?"Review school relationship":m.kind==="missing_coach"?"Review school connections":m.kind==="event"||m.kind==="event_followup"?"Review planned events":"Review coach relationship";
  const priorityAssign=(m:any)=>ph(`/messages?tab=tasks&player=${id}&assign=1&title=${encodeURIComponent(m.title)}&description=${encodeURIComponent(m.detail)}`);
  const staffMetricAction=(label:string)=>label==="Recruiting Health"?"View health details":label==="Active Schools"||label==="Offer-Stage Schools"?"View schools":label==="Open Next Steps"?"View Next Steps":label==="Planned Events"?"View planned events":"View connections";
  const activeCoachCount = coaches.filter(c=>currentColleges.some(s=>s.college_id===c.college_id)).length;
  if (loading)
    return (
      <AppShell>
        <div className="max-w-7xl mx-auto px-4 sm:px-5 md:px-8 py-6 sm:py-8">
          <div className="card p-10 text-center muted">
            Building Player 360°...
          </div>
        </div>
      </AppShell>
    );
  if (error)
    return (
      <AppShell>
        <div className="max-w-3xl mx-auto px-5 py-8">
          <div className="card p-5 sm:p-8">
            <h1 className="text-2xl font-black">Access unavailable</h1>
            <p className="muted mt-2">{error}</p>
          </div>
        </div>
      </AppShell>
    );
  const showOverview=!parent||parentTab==="overview",showProfile=!parent||parentTab==="profile",showActivity=!parent||parentTab==="activity";
  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-5 md:px-8 py-6">
        <div className="flex items-center gap-4 sm:gap-5 mb-5">
          {(athleteView||role==="admin"||role==="owner")&&!preview.active&&<PlayerPhotoUpload photoOnly athleteId={id} name={player?.full_name||"Player"} initialUrl={player?.avatar_url} onSaved={(avatar_url)=>setPlayer((p:any)=>({...p,avatar_url}))}/>}
          {role==="advisor"&&<div className="h-20 w-20 sm:h-24 sm:w-24 shrink-0 rounded-2xl border bg-slate-100 overflow-hidden grid place-items-center font-black text-slate-500">{player?.avatar_url?<img src={player.avatar_url} alt="" className="h-full w-full object-cover"/>:String(player?.full_name||"Player").split(/\s+/).slice(0,2).map(n=>n[0]).join("").toUpperCase()}</div>}
          <div className="min-w-0 flex-1"><PageHeader
            title={player?.full_name || "Player"}
            eyebrow="PLAYER 360° SNAPSHOT"
            subtitle={`${player?.class_year || "Class year not set"}${player?.positions?.length ? " · " + player.positions.join(" / ") : ""}`}
          /></div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-6 gap-3">
          {[
            ["Recruiting Health", parent?(parentPlan?.health?.score??"—"):`${intelligence.score}`, parent?(parentPlan?.health?.label||"Unavailable"):intelligence.health],
            ["Active Schools", intelligence.activeSchools, ""],
            [parent||advisor?"Offer-Stage Schools":"Target Schools", parent?(parentPlan?.offerCount??"—"):advisor?stageCounts.find(x=>x.stage==="Offer")?.count||0:intelligence.targetSchools, parent?"Includes active offer records":""],
            ["Active Coach Relationships", activeCoachCount, "At active schools"],
            ["Open Next Steps", advisor ? openWork.length : parent ? reminders.filter((r: any) => ["open", "snoozed"].includes(r.status)).length + tasks.filter((t: any) => t.status !== "completed").length : moves.length, ""],
            ["Planned Events", plannedEvents.length, "Marked Going"],
          ].map(([label, value, sub]: any) => (
            <Metric
              key={label}
              label={label}
              value={value}
              sub={sub}
              href={metricHref(label)}
              onClick={parent&&label==="Recruiting Health"?()=>setParentTab("overview"):undefined}
              action={advisor?staffMetricAction(label):undefined}
            />
          ))}
        </div>
        <PlayerViewTabs enabled={parent} value={parentTab} onChange={setParentTab}>
        <div className={`grid gap-5 items-start ${!parent||parentTab==="overview"?"xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]":"grid-cols-1"}`}>
          <div className={`min-w-0 space-y-5 ${parent&&parentTab==="profile"?"hidden":""}`} data-player360-column="main">
            {showOverview&&<section
            id="recruiting-intelligence"
            className="card p-5 scroll-mt-24"
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="rr-eyebrow">RECRUITING INTELLIGENCE</div>
                <h2 className="font-black text-xl mt-1">
                  {advisor?"Advisor Priorities":parent?"Current Recruiting Focus":"What matters right now"}
                </h2>
                {!parent&&<p className="muted text-sm mt-1">
                  {advisor?"Review where the athlete may need guidance, based on recorded relationships, offers and upcoming events. Confirm recent contact with the athlete before assigning follow-up.":"Signals surface what deserves attention and why, based on relationships, recruiting activity, open work and upcoming events."}
                </p>}
              </div>
              <Target size={22} />
            </div>
            {advisor?<div className="mt-4 space-y-3">
              {offersUnavailable&&<p className="text-xs text-amber-700">Recorded offer details could not be loaded. Offer-stage schools are still shown.</p>}
              {!advisorPriorities.length&&<p className="muted text-sm">No additional recommendations from recorded activity right now.</p>}
              {advisorPriorities.slice(0,5).map((m,i)=><div key={m.id} className={i===0?"rr-priority-card p-4":"border-b last:border-b-0 py-3"}><div className="font-bold text-sm">{advisorPriorityTitle(m)}</div><p className="muted text-xs mt-1">{advisorPriorityDetail(m)}</p><div className="flex flex-wrap gap-x-4 gap-y-2 mt-2"><Link href={priorityHref(m)} className="text-xs font-bold hover:underline">{priorityAction(m)} →</Link>{!preview.active&&<Link href={priorityAssign(m)} className="text-xs font-bold text-red-700 hover:underline">Assign Next Step →</Link>}</div></div>)}
              <details id="health-details" className="rounded-xl border p-3 scroll-mt-24"><summary className="cursor-pointer text-sm font-bold">Recruiting Health breakdown</summary><div className="mt-3 space-y-2">{intelligence.categories.map(c=><div key={c.id} className="flex justify-between gap-3 text-sm"><span>{c.label}</span><b>{c.score}/{c.max}</b></div>)}</div></details>
            </div>:parent?<div className="mt-4 space-y-3">{parentPlan?<><div className="rr-priority-card p-4"><h3 className="font-black">{PARENT_FOCUS[parentPlan.stage as keyof typeof PARENT_FOCUS]?.title}</h3><p className="text-sm mt-2">{PARENT_FOCUS[parentPlan.stage as keyof typeof PARENT_FOCUS]?.detail}</p><Link href={parentHref(PARENT_FOCUS[parentPlan.stage as keyof typeof PARENT_FOCUS]?.href||"/parent/goals")} className="text-sm font-bold text-red-700 mt-3 inline-block">{PARENT_FOCUS[parentPlan.stage as keyof typeof PARENT_FOCUS]?.action||"Review Next Steps"} →</Link></div>{moves.filter((m:any)=>m.kind!=="task").slice(0,4).map((m:any)=><Link key={m.id} href={parentHref(m.kind==="offer_deadline"?"/parent/offers?view=deadlines":m.href)} className="flex items-center gap-3 border rounded-xl p-3 rr-interactive-card"><div className="flex-1 min-w-0"><b className="text-sm">{m.kind==="offer_review"?"Review recorded offer details":m.title}</b><p className="muted text-xs mt-1">{m.detail}</p></div><ChevronRight size={16} className="text-slate-500 shrink-0"/></Link>)}</>:<p className="muted text-sm">Shared recommendations unavailable.</p>}</div>:<>{intelligence.topPriority ? (
              <div className="mt-4 rr-priority-card p-4">
                <div className="font-black">
                  {parent ? "What to support next" : advisor ? "Priority signal" : "Do this next"}:{" "}
                  {intelligence.topPriority.title}
                </div>
                <p className="text-sm mt-1">
                  {intelligence.topPriority.detail}
                </p>
                {athleteView &&
                  intelligence.topPriority.href &&
                  !preview.active && (
                    <Link
                      href={intelligence.topPriority.href}
                      className="inline-flex items-center gap-1 text-sm font-black mt-3"
                    >
                      Go to Next Step <ArrowRight size={15} />
                    </Link>
                  )}
                {advisor && !preview.active && (
                  <Link
                    href={`/messages?tab=tasks&player=${id}&title=${encodeURIComponent(intelligence.topPriority.title)}&description=${encodeURIComponent(intelligence.topPriority.detail)}`}
                    className="inline-flex items-center gap-1 text-sm font-black mt-3"
                  >
                    Assign Next Step <ArrowRight size={15} />
                  </Link>
                )}
                {parent && (
                  <Link
                    href={parentHref(intelligence.topPriority.href)}
                    className="inline-flex items-center gap-1 text-sm font-black mt-3"
                  >
                    See Details <ArrowRight size={15} />
                  </Link>
                )}
              </div>
            ) : (
              <div className="rr-empty-state mt-4">
                <div className="font-black">
                  No urgent recruiting signal right now.
                </div>
                <p className="muted text-sm mt-1">
                  Keep working the current plan and upcoming opportunities.
                </p>
              </div>
            )}
            <div className="mt-4 divide-y">
              {intelligence.signals.slice(1, 5).map((s) =>
                s.href ? (
                  <Link
                    key={s.id}
                    href={contextHref(s.href)}
                    className="block py-3 hover:bg-slate-50 -mx-2 px-2 rounded-lg"
                  >
                    <div className="font-bold text-sm">{s.title}</div>
                    <div className="muted text-xs mt-1">{s.detail}</div>
                    <div className="text-xs font-black mt-2">
                      Review Details →
                    </div>
                  </Link>
                ) : (
                  <div key={s.id} className="py-3">
                    <div className="font-bold text-sm">{s.title}</div>
                    <div className="muted text-xs mt-1">{s.detail}</div>
                  </div>
                ),
              )}
            </div>
            </>}{athleteView && (
              <Link href={ph("/health")} className="btn mt-4">
                See how Recruiting Health works <ArrowRight size={14} />
              </Link>
            )}
          </section>}
            {showOverview&&can("view_connections") && (
            <section id="active-schools" className="card p-5 scroll-mt-24">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="rr-eyebrow">CONNECTIONS</div>
                  <div className="flex items-center gap-2">
                    <School size={18} />
                    <h2 className="font-black text-lg">
                      {advisor?"Active Schools":"Priority Schools"} ({currentColleges.length})
                    </h2>
                  </div>
                </div>

              </div>
              {advisor&&stageCounts.length>0&&<div className="flex flex-wrap gap-2 mt-3">{stageCounts.map(x=><div key={x.stage} className="rounded-lg bg-slate-50 border px-3 py-2"><span className="font-black text-base">{x.count}</span> <span className="text-xs text-slate-600">{x.stage}</span></div>)}</div>}
              <div className="mt-3 divide-y">
                {visibleConnections.map((x) => {
                  const s = one(x.colleges);
                  const recordedOffer=advisor?offers.find(o=>String(o.college_id)===String(s?.id)):null;
                  const recordedNet=recordedOffer?offerTotals(recordedOffer).net:null;const recordedCoverage=recordedOffer?offerTotals(recordedOffer).coverage:null;
                  return (
                    <Link
                      key={x.id}
                      href={contextHref(`/colleges/${s?.id}${athleteQuery}`)}
                      className="py-3 flex items-center justify-between gap-3 hover:bg-slate-50 -mx-2 px-2 rounded-lg"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {parent&&parentPlan?.schoolRanks?.[x.id]&&<span className="text-xs font-bold text-slate-500 shrink-0">#{parentPlan.schoolRanks[x.id]}</span>}
                        <CollegeLogo name={s?.name||"School"} logoUrl={s?.logo_url} website={s?.website} size="md"/>
                        <span className="min-w-0"><span className="font-bold text-sm break-words">{s?.name || "School"}</span>{recordedOffer&&<span className="block text-xs text-slate-600 mt-1">Recorded offer{recordedOffer.decision_deadline?` · Decision by ${fmt(recordedOffer.decision_deadline)}`:recordedOffer.deadline_kind==="none"?" · No fixed deadline":" · No deadline recorded"}{recordedCoverage!==null?` · ${recordedCoverage.toFixed(1)}% scholarship coverage`:""}{recordedNet!==null?` · Estimated annual net cost ${new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(recordedNet)}`:" · Net cost not fully recorded"}</span>}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        <RecruitingStagePill stage={x.status}/>
                        <ArrowRight size={13} />
                      </span>
                    </Link>
                  );
                })}
                {!visibleConnections.length && (
                  <div className="rr-empty-state">
                    <div className="font-black">
                      No current school relationships.
                    </div>
                  </div>
                )}
              </div>
              {currentColleges.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowConnections((v) => !v)}
                  className="btn mt-3"
                  aria-expanded={showConnections}
                >
                  {showConnections ? (
                    <ChevronUp size={16} />
                  ) : (
                    <ChevronDown size={16} />
                  )}{" "}
                  {showConnections
                    ? "View Less"
                    : `View All ${currentColleges.length} Schools`}
                </button>
              )}
              <Link
                href={
                  parent
                    ? parentHref("/parent/connections")
                    : advisor
                      ? `/advisors/connections?player=${id}`
                      : ph("/connections")
                }
                className="btn mt-3 ml-2"
              >
                Review Connections
              </Link>
            </section>
          )}
            {!parent&&can("view_game_plan") && (
          <section id="next-moves" className="card p-5 scroll-mt-24">
            <div className="rr-eyebrow">
              {parent ? "RECRUITING GUIDANCE" : "NEXT STEPS"}
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 size={19} />
              <h2 className="font-black text-lg">
                {parent ? "Suggested Recruiting Follow-Ups" : advisor ? `${String(player?.full_name||"Player").split(" ")[0]}'s Next Steps` : "What should happen next"}
              </h2>
            </div>
            <p className="muted text-sm mt-1">
              {parent
                ? "Read-only suggestions based on recruiting activity and coach relationships. These are not assigned Next Steps or overdue reminders."
                : advisor
                  ? `Work ${String(player?.full_name||"the player").split(" ")[0]} is responsible for completing. Review progress here, and assign a new Next Step when coaching support is needed.`
                  : "Prioritized from your current recruiting state. As relationships, events and Next Steps change, this list changes too."}
            </p>
            {advisor&&<div className="flex flex-wrap gap-2 mt-3">{!preview.active&&<Link href={ph(`/messages?tab=tasks&player=${id}&assign=1`)} className="btn btn-red">Assign Next Step</Link>}{!preview.active&&<Link href={taskHref} className="btn">View All Next Steps</Link>}</div>}
            {parent && (
              <Link href={parentHref("/parent/goals")} className="inline-flex mt-3 text-sm font-bold text-red-700 hover:underline">
                View the athlete&apos;s actual Next Steps →
              </Link>
            )}
            <div className="mt-4">
              {advisor ? <div className="divide-y">{!openWork.length?<div className="py-4"><div className="font-bold text-sm">No open Next Steps</div><p className="muted text-sm mt-1">No saved tasks or open reminders. Assign a Next Step when support is needed.</p></div>:(showAllWork?openWork:openWork.slice(0,5)).map(w=>{const overdue=w.due_date&&String(w.due_date).slice(0,10)<localToday;return <div key={w.source+":"+w.id} className="py-3 flex items-start justify-between gap-3"><div className="min-w-0"><div className="font-bold text-sm">{w.title||"Recruiting follow-up"}</div><p className="muted text-xs mt-1">{w.source}{w.due_date?` · Due ${fmt(w.due_date)}`:" · No due date"}</p></div><span className={`text-xs font-bold shrink-0 ${overdue?"text-red-700":"text-slate-600"}`}>{overdue?"Overdue":w.status==="snoozed"?"Snoozed":"Open"}</span></div>})}{openWork.length>5&&<button type="button" className="btn mt-3" onClick={()=>setShowAllWork(v=>!v)}>{showAllWork?"View Less":`Show All ${openWork.length} Open Next Steps`}</button>}</div>:parent ? (
                <div className="space-y-2">
                  {moves.slice(0, 6).map((m: any) => (
                    <Link
                      href={parent ? parentHref(m.href) : staffHref(m.href)}
                      key={m.id || m.title}
                      className="block border rounded-xl p-4 rr-interactive-card"
                    >
                      <div className="font-bold text-sm">{m.title}</div>
                      {m.detail && (
                        <div className="muted text-xs mt-1">{m.detail}</div>
                      )}
                      <div className="text-xs font-black mt-2">
                        Review Details →
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <SmartNextMoves
                  moves={moves.slice(0, 6)}
                  hrefTransform={advisor ? staffHref : ph}
                  athleteId={id}
                />
              )}
            </div>
          </section>
        )}
            {showActivity&&can("view_activity") && (
            <section className="card p-5">
              <div className="rr-eyebrow">JOURNEY</div>
              <div className="flex items-center gap-2">
                <Activity size={18} />
                <h2 className="font-black text-lg">
                  Recent Recruiting Activity
                </h2>
              </div>
              <div className="mt-3 divide-y">
                {recentActivity.map((x) => {
                  const school = one(x.colleges),
                    coach = one(x.college_coaches);
                  const activityHref = parent
                    ? parentHref("/parent/journey")
                    : advisor
                      ? `/advisors/activity?player=${id}`
                      : ph(`/activity/${x.id}`);
                  return (
                    <div key={x.id} className="py-3 flex gap-3 items-start">
                      <Activity size={16} className="text-slate-500 shrink-0 mt-1"/>
                      <div className="min-w-0">
                      {school?.id ? (
                          <Link href={contextHref(`/colleges/${school.id}${athleteQuery}`)} className="font-bold text-sm hover:text-red-700 break-words">{school.name}</Link>
                        ) : <div className="font-bold text-sm">General recruiting</div>}
                      <div className="muted text-xs flex flex-wrap gap-1 mt-1">
                        <Link href={activityHref} className="hover:underline font-semibold">{x.type}</Link>
                        {coach?.id && (
                          <>
                            <span>·</span>
                            <Link
                              href={contextHref(
                                `/coaches/${coach.id}${athleteQuery}`,
                              )}
                              className="hover:underline font-semibold"
                            >
                              {[coach.first_name, coach.last_name]
                                .filter(Boolean)
                                .join(" ")}
                            </Link>
                          </>
                        )}
                        <span>
                          ·{" "}
                          {(!x.date_precision||x.date_precision === "exact") && x.date
                            ? fmt(x.date)
                            : x.date_precision === "month"
                              ? "Month known"
                              : x.date_precision === "year"
                                ? "Year known"
                                : "Date unknown"}
                        </span>
                      </div>
                      </div>
                    </div>
                  );
                })}
                {!recentActivity.length&&<p className="muted text-sm py-3">No dated recruiting activity yet. Open Journey to review all recorded activity.</p>}
              </div>
              <Link
                href={
                  parent
                    ? parentHref("/parent/journey")
                    : advisor
                      ? `/advisors/activity?player=${id}`
                      : ph("/journey")
                }
                className="btn mt-3"
              >
                Open Full Journey
              </Link>
            </section>
          )}
          </div>
          <div className={`min-w-0 space-y-5 ${parent&&parentTab==="activity"?"hidden":""}`} data-player360-column="context">
            {showProfile&&<section className="card p-5">
            <div className="rr-eyebrow">PLAYER PROFILE</div>
            <h2 className="font-black text-lg">Recruiting essentials</h2>
            <div className="mt-4 space-y-2.5 text-sm">
              <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
              <Row k="Class" v={player?.class_year || "Not set"} />
              <Row k="Position" v={player?.positions?.join(" / ") || "Not set"} />
              <Row k="Jersey #" v={player?.jersey_number || "Not set"} />
              <Row k="GPA" v={player?.gpa || "Not set"} />
              </div>
              <Row k="Home" v={[player?.home_city||signatureProfile?.highSchoolCity,player?.primary_state||signatureProfile?.highSchoolState].filter(Boolean).join(", ") || player?.home_zip || "Not set"} />
              <Row k="Interested majors" v={player?.interested_majors?.join(", ") || "Not set"} />
              <div className="pt-3 mt-3 border-t"><div className="text-[10px] font-black uppercase tracking-[.14em] text-slate-500">High School</div></div>
              <Row k="School" v={player?.school_name || "Not set"} />
              <Row k="Coach" v={signatureProfile?.highSchoolCoachName || "Not set"} />
              <Row k="Coach phone" v={signatureProfile?.highSchoolCoachPhone || "Not set"} />
              <Row k="Coach email" v={signatureProfile?.highSchoolCoachEmail || "Not set"} />
              <div className="pt-3 mt-3 border-t"><div className="text-[10px] font-black uppercase tracking-[.14em] text-slate-500">Travel Team</div></div>
              <Row k="Team" v={teamName || signatureProfile?.travelTeamName || "Not set"} />
              <Row k="Coach" v={signatureProfile?.travelTeamCoachName || "Not set"} />
              <Row k="Coach phone" v={signatureProfile?.travelTeamCoachPhone || "Not set"} />
              <Row k="Coach email" v={signatureProfile?.travelTeamCoachEmail || "Not set"} />
            </div>
            {athleteView && !preview.active && (
              <Link href="/profile" className="btn w-full mt-5">
                Update Profile
              </Link>
            )}
          </section>}
            {showProfile&&can("view_fit") && <SchoolFitPreferences fit={fitProfile} unavailable={fitUnavailable} name={player?.full_name||"Athlete"} compact/>}
            {showOverview&&can("view_events") && (
          <section id="planned-events" className="card p-5 scroll-mt-24">
            <div className="rr-eyebrow">UPCOMING EVENTS</div>
            <div className="flex items-center gap-2">
              <CalendarDays size={18} />
              <h2 className="font-black text-lg">Prepare for what is coming</h2>
            </div>
            {plannedEvents.length===0?<div className="mt-4"><div className="font-black text-2xl">0 <span className="muted font-semibold text-sm">planned</span></div><p className="muted text-sm mt-1">No upcoming events marked Going. Review Events to browse opportunities and other attendance statuses.</p></div>:null}
            <div className="grid gap-2 mt-3">
              {plannedEvents.slice(0, 6)
                .map((e) => {
                  const href = parent
                    ? parentHref("/parent/events")
                    : advisor
                      ? "/events"
                      : ph(`/events/${e.id}/prep`);
                  return (
                    <Link
                      href={href}
                      key={e.id}
                      className="block border rounded-xl p-3 rr-interactive-card"
                    >
                      <div className="font-bold text-sm">{e.name}</div>
                      <div className="muted text-xs mt-1">
                        {fmt(e.date)} ·{" "}
                        {e.status === "going"
                          ? "Going"
                          : e.status === "not_going"
                            ? "Not Going"
                            : "Considering"}
                      </div>
                      <div className="text-xs font-black mt-2">
                        {parent
                          ? "Review Event"
                          : advisor
                            ? "Browse Events"
                            : "Open Prep"}{" "}
                        →
                      </div>
                    </Link>
                  );
                })}
            </div>
            <Link
              href={parent ? parentHref("/parent/events") : ph("/events")}
              className="btn mt-3"
            >
              {advisor?"Browse Events":"Review All Events"}
            </Link>
          </section>
        )}
          </div>
        </div>
        </PlayerViewTabs>
      </div>
    </AppShell>
  );
}
function PlayerViewTabs({enabled,value,onChange,children}:{enabled:boolean;value:"overview"|"profile"|"activity";onChange:(v:"overview"|"profile"|"activity")=>void;children:React.ReactNode}){
 return <div className="mt-6">{enabled?<WorkspaceTabs<"overview"|"profile"|"activity"> tabs={[{value:"overview",label:"Overview",icon:Activity},{value:"profile",label:"Profile & School Fit",icon:UserRound},{value:"activity",label:"Recent Activity",icon:CalendarDays}]} value={value} onChange={onChange} label="Parent Player 360 views">{children}</WorkspaceTabs>:children}</div>;
}
function Metric({
  label,
  value,
  sub,
  href,
  action,
  onClick,
}: {
  label: string;
  value: any;
  sub?: string;
  href: string;
  action?: string;
  onClick?:()=>void;
}) {
  return (
    <Link href={href} onClick={onClick} className="rr-metric-card p-4 rr-interactive-card flex flex-col">
      <div className={`rr-metric-label ${action?"min-h-[2.8em]":""}`}>{label}</div>
      <div className="rr-metric-value">{value}</div>
      {sub && <div className="text-xs font-bold mt-1">{sub}</div>}
      <div className="text-[11px] font-black mt-auto pt-2">{action||"Review"} →</div>
    </Link>
  );
}
function Row({ k, v }: { k: string; v: any }) {
  return (
    <div>
      <div className="muted text-xs">{k}</div>
      <div className="font-bold mt-0.5 break-words">{v}</div>
    </div>
  );
}

export default function Player360(){return <AthleteContextBoundary page={Player360Content}/>;}
