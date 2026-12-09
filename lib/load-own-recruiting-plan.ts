import {createClient} from '@/lib/supabase-server';
import {createAdminClient} from '@/lib/supabase-admin';
import {buildSmartNextMoves} from '@/components/SmartNextMoves';
import {buildRecruitingIntelligence} from '@/lib/recruiting-intelligence';
import {DEFAULT_MONTHLY_GOALS} from '@/lib/parent-recruiting';
import {normalizeTargetRanks,planningOutcome,goalsForStage,localCalendarDay,monthlyGoalProgress} from '@/lib/recruiting-planning';
// This loader only accepts an authenticated self session, never a supplied athlete ID.
export async function loadOwnRecruitingPlan(){
 const c=await createClient();const {data:{user}}=await c.auth.getUser();if(!user)return null;
 return loadRecruitingPlanFor(c,user.id,false);
}
// Parent access is verified on the server before any privileged athlete reads.
export async function loadParentRecruitingPlan(athleteId:string,preview=false){
 const c=await createClient();const {data:{user}}=await c.auth.getUser();if(!user)return null;
 if(preview){const {data:owner,error}=await c.from('platform_roles').select('role').eq('user_id',user.id).eq('role','super_owner').maybeSingle();if(error||!owner)return null;const {data:target,error:targetError}=await c.from('user_roles').select('role').eq('user_id',athleteId).eq('role','athlete').maybeSingle();if(targetError||!target)return null;}
 else {const {data:access,error}=await c.from('parent_guardian_access').select('id').eq('parent_user_id',user.id).eq('athlete_user_id',athleteId).eq('status','active').maybeSingle();if(error||!access)return null;}
 return loadRecruitingPlanFor(c,athleteId,true);
}
async function loadRecruitingPlanFor(c:Awaited<ReturnType<typeof createClient>>,uid:string,parent:boolean){
 const admin=createAdminClient();
 const [colleges,coaches,interactions,tasks,events,debriefs,requests,profile,offers,ranks,senders]=await Promise.all([
 c.from('athlete_colleges').select('id,college_id,status,created_at,colleges(id,name,division,state)').eq('athlete_user_id',uid).is('archived_at',null),
 c.from('athlete_coaches').select('id,coach_id,college_id,last_contact_date,next_step,archived_at,colleges(id,name),college_coaches(id,first_name,last_name,title)').eq('athlete_user_id',uid).is('archived_at',null),
 admin.from('interactions').select('id,coach_id,college_id,type,date,date_precision,created_at,initiated_by,source').eq('athlete_user_id',uid).order('date',{ascending:false,nullsFirst:false}).order('created_at',{ascending:false}).limit(200),
 c.from('advisor_tasks').select('id,title,description,due_date,status,completed_at,created_at,created_by_user_id,athlete_user_id').eq('athlete_user_id',uid).order('due_date',{ascending:true,nullsFirst:false}).limit(20),
 c.from('athlete_events').select('id,status,events(id,name,type,date,location,college_id,colleges(id,name))').eq('athlete_user_id',uid),
 c.from('event_debriefs').select('event_id').eq('athlete_user_id',uid),
 c.from('athlete_advisor_assignments').select('id,advisor_user_id,invited_at,status').eq('athlete_user_id',uid).eq('status','pending'),
 c.from('profiles').select('timezone').eq('id',uid).maybeSingle(),
 (parent?admin:c).from('athlete_school_offers').select('college_id,status,decision_deadline,deadline_kind,entry_method,annual_cost,combined_aid,quoted_balance,quote_basis,tuition_fees,housing_meals,other_costs,academic_aid,athletic_aid,other_grants').eq('athlete_user_id',uid),
 admin.from('audit_log').select('entity_id,metadata,created_at').eq('actor_user_id',uid).eq('entity_type','athlete_college_target_rank').order('created_at',{ascending:false}),
 admin.from('gmail_recruiting_messages').select('interaction_id,extracted_data').eq('athlete_user_id',uid).order('received_at',{ascending:false}).limit(100)
 ]);
 if([colleges,coaches,interactions,tasks,events,debriefs,requests,profile,offers,ranks,senders].some(r=>r.error))throw new Error('Recruiting recommendation sources unavailable');
 const rankMap:Record<string,number>={},seen=new Set<string>();
 for(const row of ranks.data||[]){if(seen.has(row.entity_id))continue;seen.add(row.entity_id);const rank=Number((row.metadata as any)?.rank);if(Number.isFinite(rank)&&rank>0)rankMap[row.entity_id]=rank}
 const senderMap=new Map((senders.data||[]).map(row=>[row.interaction_id,row.extracted_data]));
 const advisorIds=[...new Set((requests.data||[]).map(r=>r.advisor_user_id))];
 const people=advisorIds.length?await admin.from('profiles').select('id,full_name,email').in('id',advisorIds):{data:[],error:null};
 const names=new Map((people.data||[]).map(r=>[r.id,r.full_name||r.email]));
 const active=colleges.data||[],activity=(interactions.data||[]).map(r=>({...r,gmailSender:senderMap.get(r.id)||null})),offerRows=offers.data||[],timezone=profile.data?.timezone||'America/Chicago';
 const outcome=planningOutcome(active,offerRows,activity);
 const activeSchoolIds=new Set(active.map(r=>r.college_id));
 const moves=buildSmartNextMoves({colleges:active,coaches:(coaches.data||[]).filter(r=>activeSchoolIds.has(r.college_id)),interactions:activity,tasks:tasks.data||[],events:(events.data||[]).map((r:any)=>({... (Array.isArray(r.events)?r.events[0]:r.events),rsvp:r.status})).filter(r=>r.id),debriefEventIds:(debriefs.data||[]).map(r=>r.event_id),advisorRequests:(parent?[]:requests.data||[]).map(r=>({...r,advisorName:names.get(r.advisor_user_id)})),targetRelationshipRanks:normalizeTargetRanks(active,rankMap),offers:offerRows,timezone});
 const schoolRanks=normalizeTargetRanks(active,rankMap);
 // Read full scoped history for monthly progress, independently of the 200-row recommendation window.
 const [fitForGoals,goalPlan]=await Promise.all([c.from('college_fit_profiles').select('completed_at').eq('user_id',uid).maybeSingle(),c.from('recruiting_game_plans').select('goals,period_start').eq('athlete_user_id',uid).order('period_start',{ascending:false}).limit(1).maybeSingle()]);
 let goalProgress:ReturnType<typeof monthlyGoalProgress>|null=null;
 if(!fitForGoals.error){
  try{
   const history:any[]=[];
   let complete=false;
   for(let offset=0;offset<10000;offset+=1000){
    const page=await admin.from('interactions').select('id,coach_id,college_id,type,date,date_precision,initiated_by').eq('athlete_user_id',uid).order('id').range(offset,offset+999);
    if(page.error)throw Error('Monthly activity unavailable');
    history.push(...(page.data||[]));if((page.data||[]).length<1000){complete=true;break}
   }
   if(complete)goalProgress=monthlyGoalProgress({colleges:active,interactions:history,events:(events.data||[]).map((r:any)=>({... (Array.isArray(r.events)?r.events[0]:r.events),rsvp:r.status})),fitComplete:!!fitForGoals.data?.completed_at,today:localCalendarDay(timezone)});
  }catch{goalProgress=null}
 }
 if(!parent)return {moves,stage:outcome.stage,offerCount:outcome.offerCount,timezone,schoolRanks,goalProgress};

 const [healthProfile,athleteProfile,reminders]=await Promise.all([
 c.from('profiles').select('profile_completed_at').eq('id',uid).maybeSingle(),
 c.from('athlete_profiles').select('class_year').eq('user_id',uid).maybeSingle(),
 c.from('reminders').select('id,title,due_date,status').eq('athlete_user_id',uid).in('status',['open','snoozed']).order('sort_order',{ascending:true,nullsFirst:false}).order('due_date',{ascending:true,nullsFirst:false}).limit(50)
 ]);
 if([healthProfile,athleteProfile,fitForGoals,reminders,goalPlan].some(r=>r.error))throw Error('Parent recruiting information unavailable');
 const health=buildRecruitingIntelligence({colleges:active,coaches:coaches.data||[],interactions:activity,reminders:reminders.data||[],tasks:tasks.data||[],events:(events.data||[]).map((r:any)=>({... (Array.isArray(r.events)?r.events[0]:r.events),rsvp:r.status})).filter(r=>r.id),offers:offerRows,healthProfile:{classYear:athleteProfile.data?.class_year||null,profileComplete:!!healthProfile.data?.profile_completed_at,fitComplete:!!fitForGoals.data?.completed_at}});
 return {moves:moves.filter(m=>m.kind!=='advisor_request'),stage:outcome.stage,offerCount:outcome.offerCount,timezone,schoolRanks,health:{score:health.score,label:health.health,categories:health.categories.map(c=>({id:c.id,label:c.label,score:c.score,max:c.max}))},goals:goalsForStage(outcome.stage,DEFAULT_MONTHLY_GOALS,Array.isArray(goalPlan.data?.goals)?goalPlan.data.goals:[]),goalPeriod:goalPlan.data?.period_start||null,goalProgress,plannedEvents:(events.data||[]).filter(r=>r.status==='going').map((r:any)=>Array.isArray(r.events)?r.events[0]:r.events).filter(r=>r?.id&&r.date>=localCalendarDay(timezone)).sort((a:any,b:any)=>String(a.date).localeCompare(String(b.date))).map((e:any)=>({id:e.id,name:e.name,date:e.date}))};
}
