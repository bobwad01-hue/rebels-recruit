import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  CalendarDays,
  School,
  Users,
  Sparkles,
  TrendingUp,
  TrendingDown,
  Flag,
  Target,
  Clock3,
} from "lucide-react";
import {localCalendarDay as eventCalendarDay} from "@/lib/recruiting-planning";
import AppShell from "@/components/AppShell";
import CoachEmailAlerts from "@/components/CoachEmailAlerts";
import PageHeader from "@/components/PageHeader";
import SmartNextMoves, {
  buildSmartNextMoves,
} from "@/components/SmartNextMoves";
import HomeTopTargets from "@/components/HomeTopTargets";
import HomeNextMove from "@/components/HomeNextMove";
import AthleteHomeWorkspace from "@/components/AthleteHomeWorkspace";
import {addCalendarDays} from "@/lib/recruiting-planning";
import {planningOutcome,PLANNING_COPY} from "@/lib/recruiting-planning";
import {loadOwnRecruitingPlan} from "@/lib/load-own-recruiting-plan";
import QuickAddMenu from "@/components/QuickAddMenu";
import HomeWhereWeStand from "@/components/HomeWhereWeStand";
import AthleteFirstRun from "@/components/AthleteFirstRun";
import PendingParentApprovals, { type PendingParentRequest } from "@/components/PendingParentApprovals";
import ReminderStickyBoard from "@/components/ReminderStickyBoard";
import AthleteHomeRefresh from "@/components/AthleteHomeRefresh";
import { createClient } from "@/lib/supabase-server";
import { createAdminClient } from "@/lib/supabase-admin";
import {
  DEFAULT_TIMEZONE,
  formatInteractionDateTime,
  getGreetingForTimezone,
} from "@/lib/us-timezones";
import { buildRelationshipInsights } from "@/lib/communication-intelligence";
import { buildRecruitingIntelligence } from "@/lib/recruiting-intelligence";
import RecruitingHealthScore from "@/components/RecruitingHealthScore";
import {
  RECRUITING_JOURNEY,
  normalizeJourneyStage,
} from "@/lib/recruiting-journey";
import { cleanDisplayNote } from "@/lib/display-notes";
import { addPreviewToHref, resolveOwnerPreview } from "@/lib/owner-preview";
export const dynamic = "force-dynamic";
const one = (v: any) => (Array.isArray(v) ? v[0] : v);
const fmt = (d: any) =>
  d
    ? new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString(
        "en-US",
        { month: "short", day: "numeric" },
      )
    : "";
export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const supabase = await createClient();
  const admin = createAdminClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError)
    return (
      <AppShell>
        <div className="max-w-5xl mx-auto px-5 py-8">
          <div role="alert" className="card p-6 border-red-200 bg-red-50">
            <div className="font-black text-lg">Home could not be loaded</div>
            <p className="text-sm mt-2 text-red-700">
              We could not verify your account. Refresh the page and try again.
            </p>
          </div>
        </div>
      </AppShell>
    );
  if (!user)
    return (
      <AppShell>
        <div className="max-w-5xl mx-auto px-5 py-8">
          <div className="card p-6">
            <div className="font-black text-lg">
              Sign in to review your recruiting home
            </div>
            <p className="muted text-sm mt-2">
              Your recruiting snapshot is available after you sign in.
            </p>
          </div>
        </div>
      </AppShell>
    );
  const sp = await searchParams;
  const preview = user
    ? await resolveOwnerPreview(supabase, user.id, sp)
    : { active: false, role: null, athleteId: null };
  const uid =
    preview.active && preview.role === "athlete" && preview.athleteId
      ? preview.athleteId
      : user?.id;
  const ph = (href: string) => addPreviewToHref(href, preview);
  const [
    colleges,
    interactions,
    reminders,
    profile,
    coachRelationships,
    tasks,
    athleteEvents,
    eventDebriefs,
    invitations,
    milestoneRows,
    fitProfile,
    athleteProfile,
    openTaskCount,
    openReminderCount,
  ] = await Promise.all([
    supabase
      .from("athlete_colleges")
      .select(
        "id,status,college_id,created_at,archived_at,colleges(id,name,division,state,website,logo_url)",
      )
      .eq("athlete_user_id", uid),
    admin
      .from("interactions")
      .select(
        "id,athlete_user_id,coach_id,college_id,type,note,date,date_precision,date_year,date_month,created_at,initiated_by,source",
      )
      .eq("athlete_user_id", uid)
      .order("date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("reminders")
      .select(
        "id,title,note,due_date,status,coach_id,college_id,color,sort_order,reminder_kind,interaction_id,colleges(id,name),college_coaches(id,first_name,last_name)",
      )
      .eq("athlete_user_id", uid)
      .in("status", ["open", "snoozed"])
      .order("sort_order", { ascending: true, nullsFirst: false })
      .order("due_date", { ascending: true, nullsFirst: false })
      .limit(50),
    supabase
      .from("profiles")
      .select("full_name,timezone,profile_completed_at")
      .eq("id", uid)
      .single(),
    supabase
      .from("athlete_coaches")
      .select(
        "id,athlete_user_id,coach_id,college_id,last_contact_date,next_step,archived_at,colleges(id,name),college_coaches(id,first_name,last_name,title)",
      )
      .eq("athlete_user_id", uid),
    supabase
      .from("advisor_tasks")
      .select("id,title,description,due_date,status,created_at")
      .eq("athlete_user_id", uid)
      .order("due_date")
      .limit(20),
    supabase
      .from("athlete_events")
      .select(
        "id,status,events(id,name,type,date,location,college_id,colleges(id,name))",
      )
      .eq("athlete_user_id", uid),
    supabase
      .from("event_debriefs")
      .select("event_id")
      .eq("athlete_user_id", uid),
    supabase
      .from("athlete_advisor_assignments")
      .select("id,advisor_user_id,relationship_type,invited_at,status")
      .eq("athlete_user_id", uid)
      .eq("status", "pending"),
    uid
      ? admin
          .from("audit_log")
          .select("entity_id,metadata,created_at")
          .eq("actor_user_id", uid)
          .eq("entity_type", "recruiting_journey")
          .order("created_at", { ascending: false })
          .limit(100)
      : (Promise.resolve({ data: [] }) as any),
    supabase.from("college_fit_profiles").select("completed_at").eq("user_id", uid).maybeSingle(),
    supabase.from("athlete_profiles").select("class_year").eq("user_id", uid).maybeSingle(),
    supabase.from("advisor_tasks").select("id,title,due_date,status",{count:"exact"}).eq("athlete_user_id",uid).neq("status","completed").order("due_date",{ascending:true,nullsFirst:false}).limit(5),
    supabase.from("reminders").select("id",{count:"exact",head:true}).eq("athlete_user_id",uid).in("status",["open","snoozed"]),
  ]);
  const sourceIssues = [
    colleges.error && "school relationships",
    interactions.error && "recruiting activity",
    reminders.error && "reminders",
    (openTaskCount.error||openReminderCount.error)&&"open Next Steps",
    profile.error && "profile details",
    coachRelationships.error && "coach relationships",
    tasks.error && "advisor-assigned Next Steps",
    athleteEvents.error && "events",
    invitations.error && "advisor requests",
    milestoneRows.error && "Journey milestones",
    fitProfile.error && "College Fit Survey",
    athleteProfile.error && "athlete profile",
  ].filter(Boolean) as string[];
  if (interactions.error)
    console.error(
      JSON.stringify({
        level: "error",
        message: "Dashboard recruiting activity query failed",
        route: "/dashboard",
        source: "interactions",
        code: interactions.error.code,
        error: interactions.error.message,
        details: interactions.error.details,
        hint: interactions.error.hint,
      }),
    );
  if ((interactions.data || []).length === 200)
    sourceIssues.push(
      "older recruiting activity beyond the 200 most recent records used for this snapshot",
    );
  const activeColleges = (colleges.data || []).filter(
      (x: any) => !x.archived_at&&!String(x.status||"").toLowerCase().includes("stop"),
    ),
    activeCoaches = (coachRelationships.data || []).filter(
      (x: any) => !x.archived_at&&activeColleges.some((school:any)=>school.college_id===x.college_id),
    );
  const interactionCollegeMap = new Map(
    (colleges.data || []).map((row: any) => [
      row.college_id,
      one(row.colleges),
    ]),
  );
  const interactionCoachMap = new Map(
    (coachRelationships.data || []).map((row: any) => [
      row.coach_id,
      one(row.college_coaches),
    ]),
  );
  const interactionRows = (interactions.data || []).map((row: any) => ({
    ...row,
    colleges: interactionCollegeMap.get(row.college_id) || null,
    college_coaches: interactionCoachMap.get(row.coach_id) || null,
  }));
  const eventRows = (athleteEvents.data || [])
    .map((r: any) => ({ ...one(r.events), rsvp: r.status }))
    .filter((r: any) => r.id);
  const advisorIds = [
    ...new Set((invitations.data || []).map((i: any) => i.advisor_user_id)),
  ];
  const { data: advisorProfiles, error: advisorProfilesError } =
    advisorIds.length
      ? await admin
          .from("profiles")
          .select("id,full_name,email")
          .in("id", advisorIds)
      : { data: [], error: null };
  if (advisorProfilesError) sourceIssues.push("advisor names");
  const apm = new Map((advisorProfiles || []).map((p: any) => [p.id, p]));
  const advisorRequests = (invitations.data || []).map((i: any) => ({
    ...i,
    advisorName:
      (apm.get(i.advisor_user_id) as any)?.full_name ||
      (apm.get(i.advisor_user_id) as any)?.email,
  }));
  const {data: targetRankRows} = await admin.from("audit_log").select("entity_id,metadata,created_at").eq("actor_user_id", uid).eq("entity_type","athlete_college_target_rank").order("created_at",{ascending:false});
  const targetRelationshipRanks: Record<string,number> = {};
  for (const row of targetRankRows || []) { if (targetRelationshipRanks[row.entity_id] == null) { const rank=Number((row.metadata as any)?.rank); if(Number.isFinite(rank)&&rank>0) targetRelationshipRanks[row.entity_id]=rank; } }
  const {data: incomingSenderRows} = await admin.from("gmail_recruiting_messages")
    .select("interaction_id,extracted_data")
    .eq("athlete_user_id", uid)
    .order("received_at", {ascending:false}).limit(100);
  const senderByInteraction = new Map((incomingSenderRows || []).filter((row:any) => row.interaction_id).map((row:any) => [row.interaction_id, row.extracted_data]));
  const smartMoveInteractions = interactionRows.map((row:any) => ({...row, gmailSender: senderByInteraction.get(row.id) || null}));
  const {data:offerRows}=!preview.active?await supabase.from('athlete_school_offers').select('college_id,status,decision_deadline').eq('athlete_user_id',uid):{data:[] as any[]};
  const schoolSummaries=activeColleges.map((rel:any)=>{
    const id=rel.college_id;
    const activity=interactionRows.filter((x:any)=>x.college_id===id);
    const last=activity.map((x:any)=>x.date||x.created_at).filter(Boolean).sort().reverse()[0]||null;
    const coachReplies=activity.filter((x:any)=>String(x.initiated_by||'').toLowerCase().includes('coach')||String(x.type||'').toLowerCase().includes('received')).length;
    const upcoming=eventRows.filter((e:any)=>e.college_id===id&&e.date>=new Date().toISOString().slice(0,10)).sort((a:any,b:any)=>String(a.date).localeCompare(String(b.date)))[0];
    const offer=(offerRows||[]).find((o:any)=>o.college_id===id);
    return {collegeId:id,logoUrl:one(rel.colleges)?.logo_url||null,website:one(rel.colleges)?.website||null,lastContact:last,coachReplies,contactCount:activity.length,upcoming:upcoming?.name||null,offerStatus:offer?.status||null,deadline:offer?.decision_deadline||null};
  });
  const ownPlan=preview.active?null:await loadOwnRecruitingPlan().catch(()=>null);
  const smartMoves = ownPlan?.moves || (preview.active?buildSmartNextMoves({
    tasks: tasks.data || [],
    coaches: activeCoaches,
    colleges: activeColleges,
    events: eventRows,
    interactions: smartMoveInteractions,
    debriefEventIds: (eventDebriefs.data || []).map((x: any) => x.event_id),
    advisorRequests,
    targetRelationshipRanks,
    offers:offerRows||[],timezone:profile.data?.timezone||DEFAULT_TIMEZONE,
  }):[]);
  const intelligence = buildRecruitingIntelligence({
    colleges: activeColleges,
    coaches: activeCoaches,
    interactions: interactionRows,
    reminders: reminders.data || [],
    tasks: tasks.data || [],
    events: eventRows,
    offers: offerRows || [],
    healthProfile: { classYear: athleteProfile.data?.class_year || null, profileComplete: !!profile.data?.profile_completed_at, fitComplete: !!fitProfile.data?.completed_at },
  });
  const insights = buildRelationshipInsights(
    activeCoaches,
    interactionRows,
  ).sort((a, b) => b.score - a.score);
  const needsFollowUp = insights.filter((r) => r.momentum === "Cooling" || (r.daysSinceContact !== 999 && r.daysSinceContact >= 14)).length;
  const stageCounts = Object.fromEntries(RECRUITING_JOURNEY.map((s) => [s, 0]));
  activeColleges.forEach((r: any) => {
    stageCounts[normalizeJourneyStage(r.status)]++;
  });
  const outcome=planningOutcome(activeColleges,offerRows||[],interactionRows);const recruitingStage=ownPlan?.stage||outcome.stage;const stageCopy=PLANNING_COPY[recruitingStage];const name = profile.data?.full_name?.split(" ")[0];
  const timezone = profile.data?.timezone || DEFAULT_TIMEZONE;
  const eventToday=eventCalendarDay(timezone),upcomingEventCards=eventRows.filter((e:any)=>e.rsvp==="going"&&e.date>=eventToday).sort((a:any,b:any)=>String(a.date).localeCompare(String(b.date))).slice(0,3);
  const eventDebriefIds=new Set((eventDebriefs.data||[]).map((e:any)=>e.event_id));
  const eventFollowups=eventRows.filter((e:any)=>e.rsvp==="going"&&e.date<eventToday&&!eventDebriefIds.has(e.id)&&/camp|visit|showcase|prospect|recruit/i.test(e.name+" "+e.type));
  const savedTasks=(openTaskCount.data||[]).filter(t=>t.status!=="completed");
  const openReminders=(reminders.data||[]).filter(r=>["open","snoozed"].includes(r.status));
  const hasOverdueTask=savedTasks.some(t=>t.due_date&&String(t.due_date).slice(0,10)<eventToday);
  const hasOverdueReminder=openReminders.some(r=>r.status==="open"&&r.due_date&&String(r.due_date).slice(0,10)<eventToday);
  const urgentDeadline=!outcome.committed&&outcome.offers.some(o=>o.decision_deadline&&String(o.decision_deadline).slice(0,10)<=addCalendarDays(eventToday,14));
  const greeting = getGreetingForTimezone(timezone);
  const recent = interactionRows.slice(0, 6);
  const milestoneData = (milestoneRows.data || []).map((m: any) => ({
    ...m,
    stage: normalizeJourneyStage(m.metadata?.stage),
    date: m.metadata?.milestone_date || String(m.created_at).slice(0, 10),
    collegeId: m.metadata?.college_id,
    note: m.metadata?.note || "",
  }));
  const recentMilestones = milestoneData.slice(0, 4);
  const collegeMap = new Map(
    activeColleges.map((r: any) => [
      r.college_id,
      one(r.colleges)?.name || "School",
    ]),
  );
  // Parent requests are private to the signed-in athlete. Never surface them
  // when an organization owner is previewing another athlete's dashboard.
  let pendingParentRequests: PendingParentRequest[] = [];
  let parentRequestError = false;
  if (!preview.active) {
    const { data: requests, error: requestError } = await supabase
      .from("parent_guardian_access")
      .select("id,parent_user_id,relationship_type")
      .eq("athlete_user_id", user.id)
      .eq("status", "pending")
      .order("created_at", { ascending: true });
    parentRequestError = !!requestError;
    if (requests?.length) {
      const { data: parents, error: parentsError } = await supabase
        .from("profiles")
        .select("id,full_name,email")
        .in("id", requests.map(row => row.parent_user_id));
      if (parentsError) parentRequestError = true;
      const names = new Map((parents || []).map(parent => [parent.id, parent]));
      pendingParentRequests = requests.map(row => {
        const parent = names.get(row.parent_user_id);
        return {
          id: row.id,
          parentName: parent?.full_name || "Parent / Guardian",
          parentEmail: parent?.email || "Email unavailable",
          relationship: row.relationship_type === "guardian" ? "guardian" : "parent",
        };
      });
    }
  }
  return (
    <AppShell>
      <div className="w-full min-w-0 max-w-7xl mx-auto px-4 sm:px-5 md:px-8 py-5 sm:py-6">
        {sourceIssues.length > 0 && (
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
            Some information is temporarily unavailable:{" "}
            {sourceIssues.join(", ")}. Your Home is using the recruiting
            information that could be loaded.
          </div>
        )}
        <PageHeader
          title={`${greeting}${name ? `, ${name}` : ""}.`}
          subtitle="Here’s what matters today."
          eyebrow={null}
          action={preview.active ? undefined : <QuickAddMenu timezone={timezone}/>}
        />
        {!preview.active && <CoachEmailAlerts variant="home" />}
        {parentRequestError && !preview.active && <div role="alert" className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-900">Parent / Guardian requests could not be loaded. <Link href="/manage-access" className="underline">Review them in Manage Access</Link>.</div>}
        {pendingParentRequests.length > 0 && <PendingParentApprovals requests={pendingParentRequests} />}
        {!preview.active && <AthleteFirstRun athleteId={uid} fitComplete={!!fitProfile.data?.completed_at} hasSchools={intelligence.activeSchools > 0} />}
        {!preview.active&&<AthleteHomeRefresh/>}
        <div className="grid xl:grid-cols-[minmax(0,1fr)_290px] xl:grid-rows-[auto_1fr] gap-6 items-start"><div className="min-w-0 xl:col-start-1 xl:row-start-1">
        <section className="card w-full min-w-0 p-4 sm:p-5">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 min-w-0">
            <div className="min-w-0">
              <div className="rr-eyebrow">RECRUITING OVERVIEW</div>
              <h2 className="text-xl sm:text-2xl font-black mt-1">{stageCopy.title}</h2>
              <p className="muted text-sm mt-1">{recruitingStage==="decide"?"You have reached the offer stage. Compare your options and decide what fits you best.":stageCopy.detail}</p>
            </div>
            {(recruitingStage==="momentum"||recruitingStage==="decide"||recruitingStage==="committed")&&(<Link
              href={ph("/health")}
              className="rounded-xl border bg-slate-50 px-4 py-3 w-full min-w-0 lg:w-auto lg:min-w-[160px] block hover:bg-slate-100 transition-colors"
            >
              <div className="rr-metric-label">Recruiting Health</div>
              <div className="mt-2"><RecruitingHealthScore score={intelligence.score} health={intelligence.health} size="sm"/></div>
              <div className="text-xs font-black mt-2 inline-flex items-center gap-1">
                View health details <ArrowRight size={12} />
              </div>
            </Link>)}
          </div>
          <HomeNextMove moves={smartMoves.map(m=>({...m,href:ph(m.href)}))} athleteId={uid||''} preview={preview.active} unavailable={!preview.active&&!ownPlan} composeHref={ph("/compose-email")}/>
        </section>
        {!fitProfile.data?.completed_at && intelligence.activeSchools > 0 && (
          <section className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 sm:px-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3"><div className="flex-1 min-w-0">
              <div className="rr-eyebrow">SCHOOL FIT</div><div className="font-black text-lg mt-1">Tell us what matters to you in a college.</div>
              <p className="text-sm text-slate-700 mt-1">Your answers help shape school discovery and other recommendations throughout your recruiting journey.</p>
            </div><Link href={ph("/fit-profile")} className="btn shrink-0">Complete School Fit <ArrowRight size={15} /></Link></div>
          </section>
        )}
        {(hasOverdueTask||hasOverdueReminder||urgentDeadline||eventFollowups.length>0)&&<section aria-label="Recruiting actions needing attention" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm"><div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {urgentDeadline&&<Link href={ph("/offers")} className="font-semibold text-amber-900 hover:underline">Review recorded decision deadlines →</Link>}
          {hasOverdueTask&&<Link href={ph("/game-plan#next-moves")} className="font-semibold text-amber-900 hover:underline">Overdue Next Steps →</Link>}
          {hasOverdueReminder&&<a href="#my-reminders" className="font-semibold text-amber-900 hover:underline">Overdue reminders →</a>}
          {eventFollowups.length>0&&<Link href={ph("/events?tab=mine")} className="font-semibold text-amber-900 hover:underline">{eventFollowups.length} past {eventFollowups.length===1?"event needs":"events need"} a debrief →</Link>}
        </div></section>}
        </div>
        <div id="my-reminders" className="min-w-0 px-2 scroll-mt-24 xl:px-0 xl:sticky xl:top-5 xl:scroll-mt-6 xl:col-start-2 xl:row-start-1 xl:row-span-2">{reminders.error?<div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Reminders could not be loaded. Refresh to try again.</div>:<ReminderStickyBoard initial={reminders.data || []} athleteId={uid} editable={!preview.active}/>}</div>
        <div className="min-w-0 xl:col-start-1 xl:row-start-2">
          <AthleteHomeWorkspace athleteId={uid||''} preview={preview.active} unavailable={!preview.active&&!ownPlan} moves={smartMoves.map(m=>({...m,href:ph(m.href)}))} gamePlanHref={ph("/game-plan#next-moves")}
            schools={<HomeWhereWeStand athleteId={uid} preview={preview.active} summaries={schoolSummaries}/>}
            nextSteps={<section className="card p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="font-black text-lg">Your Next Steps</h2><p className="muted text-xs mt-1">Your saved tasks and reminders.</p></div><Link href={ph("/game-plan#next-moves")} className="text-xs font-bold text-red-700 hover:underline">View Game Plan <ArrowRight size={12} className="inline"/></Link></div>
          {(openTaskCount.error||reminders.error||openReminderCount.error)&&<p role="alert" className="mt-3 text-sm text-amber-800">Some saved Next Steps are unavailable. Refresh to try again.</p>}
          {!openTaskCount.error&&savedTasks.length>0&&<div className="mt-4"><h3 className="text-xs font-bold text-slate-600">Saved Next Steps</h3><div className="mt-2 divide-y">{savedTasks.map(task=><Link key={task.id} href={ph("/game-plan#next-moves")} className="flex items-start gap-2 py-2.5 text-sm hover:text-red-700"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-slate-500"/><div className="min-w-0"><div className="font-semibold break-words">{task.title}</div>{task.due_date&&<p className={"text-xs mt-1 "+(String(task.due_date).slice(0,10)<eventToday?"text-red-700":"text-slate-500")}>{String(task.due_date).slice(0,10)<eventToday?"Overdue":"Due"} {fmt(task.due_date)}</p>}</div></Link>)}</div>{(openTaskCount.count??0)>savedTasks.length&&<Link href={ph("/game-plan#next-moves")} className="text-xs font-bold text-red-700">View remaining Next Steps →</Link>}</div>}
          {!reminders.error&&openReminders.length>0&&<div className="mt-4"><h3 className="text-xs font-bold text-slate-600">My Reminders</h3><div className="mt-2 divide-y">{openReminders.slice(0,3).map(r=><a key={r.id} href="#my-reminders" className="flex items-start gap-2 py-2.5 text-sm hover:text-red-700"><Clock3 size={16} className="mt-0.5 shrink-0 text-slate-500"/><div className="min-w-0"><div className="font-semibold break-words">{r.title}</div><p className="muted text-xs mt-1">{[r.status==="snoozed"?"Snoozed":r.due_date?fmt(r.due_date):"",one(r.colleges)?.name].filter(Boolean).join(" · ")}</p></div></a>)}</div>{(openReminderCount.count??0)>3&&<a href="#my-reminders" className="text-xs font-bold text-red-700">View reminders →</a>}</div>}
          {!openTaskCount.error&&!reminders.error&&!openReminderCount.error&&!savedTasks.length&&!openReminders.length&&<p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm muted">No saved Next Steps or reminders.</p>}
        </section>}
            events={<section className="card p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-2"><div><div className="rr-eyebrow">RECRUITING EVENTS</div><h2 className="font-black text-lg">Your Recruiting Events</h2></div><Link href={ph("/events")} className="text-xs font-bold text-red-700 hover:underline">View Events <ArrowRight size={12} className="inline"/></Link></div><div className="mt-3 divide-y">{upcomingEventCards.length===0&&<div className="flex items-start gap-3 py-2 text-sm"><CalendarDays size={18} className="mt-0.5 shrink-0 text-slate-500"/><div><b>{athleteEvents.error?"Upcoming events unavailable":"No upcoming events planned"}</b><p className="muted text-xs mt-1">{athleteEvents.error?"Refresh to try again.":"Explore camps, showcases and campus visits."}</p></div></div>}{upcomingEventCards.map((e:any)=><Link key={e.id} href={ph("/events/"+e.id+"/prep")} className="flex items-center justify-between gap-3 py-3 hover:text-red-700"><div><b className="text-sm">{e.name}</b><p className="muted text-xs">{new Date(e.date+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"})} · {e.location||e.type}</p></div><span className="shrink-0 text-xs font-bold text-orange-700">Event Prep →</span></Link>)}</div>{eventFollowups.length>0&&<Link href={ph("/events?tab=mine")} className="mt-2 block rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm font-bold text-orange-800">{eventFollowups.length} past {eventFollowups.length===1?"event needs":"events need"} a debrief →</Link>}</section>}
          />
        </div></div>
     </div>
    </AppShell>
  );
}
function Empty({ text }: { text: string }) {
  return <div className="py-6 text-center muted text-sm">{text}</div>;
}
