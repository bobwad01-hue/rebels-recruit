"use client";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {localCalendarDay} from "@/lib/recruiting-planning";
import {INTERACTION_TYPES as types, initiationForType,followUpDate} from "@/lib/interaction-workspace";
import {InteractionKindFields,InteractionFollowUp} from "@/components/InteractionFields";
import {saveManualInteraction} from "@/lib/save-manual-interaction";
import {announceDataChanged,announceSuccessAfterReload} from "@/lib/feedback";
import AppShell from "@/components/AppShell";
import { createClient } from "@/lib/supabase-browser";
import {
  interactionDatePayload,
  type InteractionDatePrecision,
} from "@/lib/interaction-dates";

export default function NewActivityForm() {
  const sp = useSearchParams();
  const requestedAthlete = sp.get("athlete") || "";
  const requestedType = sp.get("type") || "";
  const requestedInitiated = sp.get("initiated") || "";
  const requestedChannel = sp.get("channel") || "";
  const initialType = types.includes(requestedType)
    ? requestedType
    : "Email Received";
  const [targetAthlete, setTargetAthlete] = useState("");
  const [actorId, setActorId] = useState("");
  const [colleges, setColleges] = useState<any[]>([]);
  const [coaches, setCoaches] = useState<any[]>([]);
  const [college, setCollege] = useState(sp.get("college") || "");
  const [coach, setCoach] = useState(sp.get("coach") || "");
  const [type, setType] = useState(initialType);
  const [initiated, setInitiated] = useState(
    ["Athlete", "Coach", "Advisor", "Other"].includes(requestedInitiated)
      ? requestedInitiated
      : initiationForType(initialType,"Coach"),
  );
  const [note, setNote] = useState("");
  const [followDaysValue, setFollowDaysValue] = useState("");
  const [datePrecision, setDatePrecision] =
    useState<InteractionDatePrecision>("exact");
  const [timezone,setTimezone]=useState("America/Chicago");
  const [customFollow,setCustomFollow]=useState("");
  const saveLock=useRef(false);
  const [date, setDate] = useState(localCalendarDay());
  const [monthValue, setMonthValue] = useState(
    localCalendarDay().slice(0,7),
  );
  const [yearValue, setYearValue] = useState(localCalendarDay().slice(0,4));
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [draftStatus, setDraftStatus] = useState("");
  const [draftReady, setDraftReady] = useState(false);
  const draftKey = actorId ? `rr-activity-draft:v2:${actorId}:${requestedAthlete || actorId}:${sp.get("college")||"all"}:${sp.get("coach")||"all"}:${requestedType||"any"}` : "";const loggingCoachReply=type==="Email Received"&&initiated==="Coach";
  useEffect(() => {
    if(!draftKey)return;
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const draft = JSON.parse(saved);
        if (!sp.get("college") && draft.college) setCollege(draft.college);
        if (!sp.get("coach") && !sp.get("college") && draft.coach) setCoach(draft.coach);
        if (!requestedType && types.includes(draft.type)) setType(draft.type);
        if (!requestedInitiated && !requestedType && draft.initiated)
          setInitiated(draft.initiated);
        if (typeof draft.note === "string") setNote(draft.note);
        if (typeof draft.followDaysValue === "string")
          setFollowDaysValue(draft.followDaysValue);
        if (["exact", "month", "year", "unknown"].includes(draft.datePrecision))
          setDatePrecision(draft.datePrecision);
        if(typeof draft.customFollow==="string")setCustomFollow(draft.customFollow);
        if (draft.date) setDate(draft.date);
        if (draft.monthValue) setMonthValue(draft.monthValue);
        if (draft.yearValue) setYearValue(draft.yearValue);
        setDraftStatus("Your saved draft was recovered.");
      }
    } catch {
      localStorage.removeItem(draftKey);
    }
    setDraftReady(true);
  }, [draftKey, requestedInitiated, requestedType, sp]);
  useEffect(() => {
    if (!draftReady||!draftKey) return;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          college,
          coach,
          type,
          initiated,
          note,
          followDaysValue,
          customFollow,
          datePrecision,
          date,
          monthValue,
          yearValue,
          savedAt: new Date().toISOString(),
        }),
      );
    } catch {}
    if (note || college)
      setDraftStatus((old) => old || "Draft saved on this device.");
  }, [
    draftKey,
    draftReady,
    college,
    coach,
    type,
    initiated,
    note,
    followDaysValue,
    customFollow,
    datePrecision,
    date,
    monthValue,
    yearValue,
  ]);
  useEffect(() => {
    const c = createClient();
    c.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      const athlete = requestedAthlete || user.id;
      const {data:profile}=await c.from("profiles").select("timezone").eq("id",athlete).maybeSingle();
      const zone=profile?.timezone||"America/Chicago",today=localCalendarDay(zone);setTimezone(zone);setDate(today);setMonthValue(today.slice(0,7));setYearValue(today.slice(0,4));
      setActorId(user.id);
      setTargetAthlete(athlete);
      if (athlete !== user.id && !requestedInitiated) setInitiated("Advisor");
      const { data } = await c
        .from("athlete_colleges")
        .select("college_id,colleges(id,name)")
        .eq("athlete_user_id", athlete);
      setColleges((data || []).map((x: any) => Array.isArray(x.colleges)?x.colleges[0]:x.colleges).filter(Boolean));
    });
  }, [requestedAthlete, requestedInitiated]);
  useEffect(() => {
    if (!college) {
      setCoaches([]);
      return;
    }
    let active=true;setCoaches([]);
    createClient()
      .from("college_coaches")
      .select("*")
      .eq("college_id", college)
      .order("last_name")
      .then(({ data }) => {if(active)setCoaches(data || [])});return()=>{active=false};
  }, [college]);
  useEffect(() => {
    if (datePrecision !== "exact") setFollowDaysValue("");
  }, [datePrecision]);
  async function save(e:React.FormEvent){
   e.preventDefault();if(saveLock.current||saving)return;setMessage("");const today=localCalendarDay(timezone);
   const dateFields=interactionDatePayload(datePrecision,date,monthValue,yearValue);
   if(!college||!colleges.some(c=>c.id===college)){setMessage("Choose a school from your recruiting list.");return}
   if(coach&&!coaches.some(c=>c.id===coach)){setMessage("Choose a coach from this school.");return}
   if(datePrecision==="exact"&&(!dateFields.date||dateFields.date>today)||datePrecision==="month"&&(!dateFields.date_year||!dateFields.date_month)||datePrecision==="year"&&!dateFields.date_year){setMessage("Choose valid date information.");return}
   const due=followUpDate(date,followDaysValue,customFollow,today);if(followDaysValue&&!due){setMessage("Choose a valid follow-up date.");return}
   saveLock.current=true;setSaving(true);
   try{const c=createClient(),{data:{user}}=await c.auth.getUser();if(!user||!targetAthlete||user.id!==actorId)throw Error("Unable to verify your account.");
    const result=await saveManualInteraction(c,{athlete_user_id:targetAthlete,actor_user_id:user.id,college_id:college,coach_id:coach||null,type,initiated_by:initiated,...dateFields,note:note.trim()},due,()=>window.confirm("RLTNL already logged an email to this school on this date. Only continue if this is a different email."));
    if(!result)return;
    try{localStorage.removeItem(draftKey)}catch{}
    setDraftReady(false);announceDataChanged({entity:"interaction",action:"created",id:result.interaction.id,payload:result.interaction});
    if(result.reminder)announceDataChanged({entity:"reminder",action:"created",id:result.reminder.id,payload:result.reminder});
    announceSuccessAfterReload(result.message);location.href=requestedAthlete?"/advisors/player/"+targetAthlete:sp.get("returnTo")==="email-history"?"/compose-email?tab=history":"/journey";
   }catch(e:any){setMessage(e?.message||"Could not save interaction.")}finally{setSaving(false);saveLock.current=false}
  }

  return (
    <AppShell>
      <div className="max-w-2xl mx-auto px-5 md:px-8 py-8">
        <div className="card p-6">
          <h1 className="text-2xl font-black">Quick Log Interaction</h1>
          <p className="muted mt-1">
            {requestedChannel
              ? `${requestedChannel} is already selected. Add only what matters, then save.`
              : `Capture what happened in about 10–15 seconds.`}
            {requestedAthlete
              ? " This interaction will be added to the selected player’s timeline."
              : ""}
          </p>
          {draftStatus && (
            <div
              role="status"
              className="mt-3 text-xs font-semibold text-slate-600"
            >
              {draftStatus}
            </div>
          )}
          <div className="mt-4 rounded-xl border bg-slate-50 p-3 text-sm">
            <span className="font-bold">Before you start:</span> the school must
            already be in Active Schools. A coach and follow-up reminder are
            optional.{" "}
            <Link className="font-bold underline" href="/discover#all-schools">
              Add a school
            </Link>
          </div>
          {loggingCoachReply && <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-slate-800"><strong>Logging a coach reply:</strong> Coach emails arrive directly in your Gmail inbox. RLTNL does not read or import them. Select the school and coach, enter the date and a brief summary, and optionally set a follow-up reminder. Do not paste private email content unless needed.</div>}
          <form onSubmit={save} className="space-y-5 mt-7">
            <label className="block">
              <span className="text-sm font-bold">School</span>
              <select
                className="input mt-1"
                value={college}
                onChange={(e) => {
                  setCollege(e.target.value);
                  setCoach("");
                }}
                required
              >
                <option value="">Choose a school</option>
                {colleges.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-bold">Coach</span>
              <select
                className="input mt-1"
                value={coach}
                onChange={(e) => setCoach(e.target.value)}
                disabled={!college}
              >
                <option value="">Select a coach</option>
                {coaches.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.first_name} {c.last_name}
                    {c.title ? ` · ${c.title}` : ""}
                  </option>
                ))}
              </select>
              <p className="muted text-xs mt-1">
                Add coaches from the school page if the list is empty.
              </p>
            </label>
            <InteractionKindFields type={type} initiated={initiated} onChange={(t,i)=>{setType(t);setInitiated(i)}} disabled={saving}/>
            <label className="block">
              <span className="text-sm font-bold">Date information</span>
              <select
                className="input mt-1"
                value={datePrecision}
                onChange={(e) =>
                  setDatePrecision(e.target.value as InteractionDatePrecision)
                }
              >
                <option value="exact">Specific date</option>
                <option value="month">Month and year</option>
                <option value="year">Year only</option>
                <option value="unknown">Date unknown</option>
              </select>
            </label>
            {datePrecision === "exact" && (
              <label className="block">
                <span className="text-sm font-bold">Specific date</span>
                <input
                  className="input mt-1"
                  type="date"
                  max={localCalendarDay(timezone)}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </label>
            )}
            {datePrecision === "month" && (
              <label className="block">
                <span className="text-sm font-bold">Month and year</span>
                <input
                  className="input mt-1"
                  type="month"
                  value={monthValue}
                  onChange={(e) => setMonthValue(e.target.value)}
                  required
                />
              </label>
            )}
            {datePrecision === "year" && (
              <label className="block">
                <span className="text-sm font-bold">Year</span>
                <input
                  className="input mt-1"
                  type="number"
                  min="2000"
                  max="2100"
                  value={yearValue}
                  onChange={(e) => setYearValue(e.target.value)}
                  required
                />
              </label>
            )}
            {datePrecision === "unknown" && (
              <div className="rounded-xl border p-3 text-sm muted">
                This interaction will count in relationship history, but it will
                not affect recency, cadence, communication-gap or stale-contact
                calculations.
              </div>
            )}
            <label className="block">
              <span className="text-sm font-bold">
                What mattered?{" "}
                <span className="font-normal text-slate-400">Optional</span>
              </span>
              <textarea
                className="input mt-1 min-h-20"
                placeholder={
                  type === "Recruit Me Form Submitted"
                    ? "Example: Submitted UCM Recruit Me form with graduation year, position and video link."
                    : "Example: Coach asked for my fall schedule."
                }
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <InteractionFollowUp choice={followDaysValue} custom={customFollow} today={localCalendarDay(timezone)} onChange={setFollowDaysValue} onCustom={setCustomFollow} disabled={datePrecision!=="exact"||saving}/>
            {message && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700"
              >
                {message} Your draft is still saved. Correct the issue and try
                again.
              </div>
            )}
            <button className="btn btn-red w-full" disabled={saving||!actorId||!draftReady||!college}>
              {saving ? "Saving Interaction..." : "Save Interaction"}
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
