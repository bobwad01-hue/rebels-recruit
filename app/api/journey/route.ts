import {GMAIL_INBOX_MONITORING_ENABLED} from '@/lib/gmail-feature-mode';
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-admin";
import { createClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user)
    return NextResponse.json(
      { error: "Your session could not be verified. Please sign in again." },
      { status: 401 },
    );

  const admin = createAdminClient();
  let athleteUserId = user.id;
  const url = new URL(request.url);
  const previewRole = url.searchParams.get("previewRole");
  const previewAthlete = url.searchParams.get("previewAthlete");
  if (previewRole === "athlete" && previewAthlete) {
    const [{ data: platform }, { data: athleteRole }] = await Promise.all([
      admin.from("platform_roles").select("role").eq("user_id", user.id).eq("role", "super_owner").maybeSingle(),
      admin.from("user_roles").select("user_id").eq("user_id", previewAthlete).eq("role", "athlete").maybeSingle(),
    ]);
    if (!platform || !athleteRole) return NextResponse.json({error:"Preview access unavailable."},{status:403});
    athleteUserId = previewAthlete;
  }
  const selection="id,type,date,date_precision,date_year,date_month,created_at,note,initiated_by,actor_user_id,source,email_subject,email_type,email_content,email_content_html,gmail_message_id,gmail_thread_id,gmail_sender_email,follow_up_due_date,follow_up_completed_at,college_id,coach_id";
  async function loadActivities(){
    const all:any[]=[];let truncated=false;
    for(let offset=0;offset<=5000;offset+=500){
      const result=await admin.from("interactions").select(selection).eq("athlete_user_id",athleteUserId).order("date",{ascending:false,nullsFirst:false}).order("created_at",{ascending:false}).order("id").range(offset,offset+499);
      if(result.error)return {data:[],error:result.error,truncated:false};
      if(offset===5000){truncated=!!result.data?.length;break}
      all.push(...(result.data||[]));if((result.data||[]).length<500)break;
    }
    return {data:all,error:null,truncated};
  }
  const [activityResult, profileResult, relationshipResult, gmailResult, reminderResult, offerResult, debriefResult] = await Promise.all(
    [
      loadActivities(),
      admin.from("profiles").select("timezone").eq("id", athleteUserId).maybeSingle(),
      admin
        .from("athlete_colleges")
        .select("college_id,status,archived_at")
        .eq("athlete_user_id", athleteUserId),
      admin.from("gmail_recruiting_messages").select("interaction_id,recruiting_intent,summary,action_required,next_action,action_due_date,subject,received_at,extracted_data,action_state,action_decision,action_updated_at").eq("athlete_user_id", athleteUserId),
      admin.from('reminders').select('interaction_id,due_date,status').eq('athlete_user_id',athleteUserId).neq('status','completed').order('due_date',{ascending:true}).limit(1000),
      athleteUserId===user.id?supabase.from('athlete_school_offers').select('college_id,offer_date,offer_type,status').eq('athlete_user_id',athleteUserId):Promise.resolve({data:[],error:null}),
      athleteUserId===user.id?supabase.from('event_debriefs').select('event_id,what_happened').eq('athlete_user_id',athleteUserId):Promise.resolve({data:[],error:null}),
    ],
  );

  const initialError =
    activityResult.error || profileResult.error || relationshipResult.error || gmailResult.error;
  if (initialError) {
    console.error(
      JSON.stringify({
        level: "error",
        message: "Journey data query failed",
        route: "/api/journey",
        code: initialError.code,
        error: initialError.message,
        details: initialError.details,
        hint: initialError.hint,
      }),
    );
    return NextResponse.json(
      { error: "Journey information is temporarily unavailable." },
      { status: 500 },
    );
  }

  const activity = activityResult.data || [];
  const archivedEmailIds:string[]=[];
  if(url.searchParams.get('emailHistory')==='1'){
    for(let offset=0;;offset+=500){
      const result=await admin.from('email_history_archives').select('interaction_id').eq('athlete_user_id',athleteUserId).order('interaction_id').range(offset,offset+499);
      if(result.error)return NextResponse.json({error:'Email archive is temporarily unavailable.'},{status:500});
      archivedEmailIds.push(...(result.data||[]).map(row=>String(row.interaction_id)));
      if((result.data||[]).length<500)break;
    }
  }
  const dueByInteraction=new Map<string,string>();
  for(const r of reminderResult.data||[]){if(r.interaction_id&&r.due_date&&!dueByInteraction.has(r.interaction_id))dueByInteraction.set(r.interaction_id,r.due_date)}
  const gmailMap = new Map((gmailResult.data || []).filter(row=>row.interaction_id).map(row=>[row.interaction_id,row]));
  const relationships = relationshipResult.data || [];
  const offers=offerResult.error?[]:offerResult.data||[];
  const completedEventIds:string[]=[...new Set<string>((debriefResult.error?[]:debriefResult.data||[]).filter(row=>String(row.what_happened||'').trim()).map(row=>String(row.event_id)))];
  const eventResult=await lookup('events','id,name,type,date,college_id',completedEventIds);
  const completedEvents=eventResult.error?[]:eventResult.data||[];
  const collegeIds = [
    ...new Set(
      [...activity, ...relationships,...offers,...completedEvents]
        .map((row) => row.college_id)
        .filter(Boolean),
    ),
  ] as string[];
  const coachIds = [
    ...new Set(activity.map((row) => row.coach_id).filter(Boolean)),
  ] as string[];
  async function lookup(table:string,fields:string,ids:string[]){const data:any[]=[];for(let i=0;i<ids.length;i+=200){const result=await admin.from(table).select(fields).in("id",ids.slice(i,i+200));if(result.error)return {data:[],error:result.error};data.push(...(result.data||[]))}return {data,error:null}}
  const [collegeResult, coachResult] = await Promise.all([
    lookup("colleges","id,name,logo_url",collegeIds),
    lookup("college_coaches","id,first_name,last_name",coachIds),
  ]);
  const relatedError = collegeResult.error || coachResult.error;
  if (relatedError) {
    console.error(
      JSON.stringify({
        level: "error",
        message: "Journey relationship query failed",
        route: "/api/journey",
        code: relatedError.code,
        error: relatedError.message,
        details: relatedError.details,
        hint: relatedError.hint,
      }),
    );
    return NextResponse.json(
      { error: "Journey information is temporarily unavailable." },
      { status: 500 },
    );
  }

  const collegeMap = new Map(
    (collegeResult.data || []).map((row) => [row.id, row]),
  );
  const coachMap = new Map(
    (coachResult.data || []).map((row) => [row.id, row]),
  );
  return NextResponse.json(
    {
      ...(url.searchParams.get('emailHistory')==='1'?{archivedEmailIds}:{}),
      activities: activity.map((row) => ({
        ...row,
        open_reminder_due: dueByInteraction.get(row.id)||null,
        can_continue_thread: GMAIL_INBOX_MONITORING_ENABLED && athleteUserId===user.id && row.type==='Email Sent' && row.source==='automatic' && row.actor_user_id===user.id && !!row.coach_id && !!row.gmail_message_id && !!row.gmail_thread_id,
        colleges: row.college_id
          ? collegeMap.get(row.college_id) || null
          : null,
        gmail_intelligence: gmailMap.get(row.id) || null,
        gmail_received_at: gmailMap.get(row.id)?.received_at || null,
        college_coaches: row.coach_id
          ? coachMap.get(row.coach_id) || null
          : null,
      })),
      relationships: relationships.map((row) => ({
        ...row,
        colleges: collegeMap.get(row.college_id) || null,
      })),
      milestoneOffers:offers.map(row=>({...row,colleges:collegeMap.get(row.college_id)||null})),
      milestoneEvents:completedEvents.map(row=>({...row,colleges:collegeMap.get(row.college_id)||null})),
      milestoneDetailsUnavailable:!!offerResult.error||!!debriefResult.error||!!eventResult.error||athleteUserId!==user.id,
      timezone: profileResult.data?.timezone || null,
      truncated: activityResult.truncated,
      reminderDetailsUnavailable: !!reminderResult.error || (reminderResult.data||[]).length>=1000,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
