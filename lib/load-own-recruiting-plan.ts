import {createClient} from '@/lib/supabase-server';
import {createAdminClient} from '@/lib/supabase-admin';
import {buildSmartNextMoves} from '@/components/SmartNextMoves';
import {normalizeTargetRanks,planningOutcome} from '@/lib/recruiting-planning';
// This loader only accepts an authenticated self session, never a supplied athlete ID.
export async function loadOwnRecruitingPlan(){
 const c=await createClient();const {data:{user}}=await c.auth.getUser();if(!user)return null;
 const uid=user.id,admin=createAdminClient();
 const [colleges,coaches,interactions,tasks,events,debriefs,requests,profile,offers,ranks,senders]=await Promise.all([
 c.from('athlete_colleges').select('id,college_id,status,created_at,colleges(id,name,division,state)').eq('athlete_user_id',uid).is('archived_at',null),
 c.from('athlete_coaches').select('id,coach_id,college_id,last_contact_date,next_step,archived_at,colleges(id,name),college_coaches(id,first_name,last_name,title)').eq('athlete_user_id',uid).is('archived_at',null),
 admin.from('interactions').select('id,coach_id,college_id,type,date,date_precision,created_at,initiated_by,source').eq('athlete_user_id',uid).order('date',{ascending:false,nullsFirst:false}).order('created_at',{ascending:false}).limit(200),
 c.from('advisor_tasks').select('id,title,description,due_date,status,completed_at,created_at,created_by_user_id,athlete_user_id').eq('athlete_user_id',uid).order('due_date',{ascending:true,nullsFirst:false}).limit(20),
 c.from('athlete_events').select('id,status,events(id,name,type,date,location,college_id,colleges(id,name))').eq('athlete_user_id',uid),
 c.from('event_debriefs').select('event_id').eq('athlete_user_id',uid),
 c.from('athlete_advisor_assignments').select('id,advisor_user_id,invited_at,status').eq('athlete_user_id',uid).eq('status','pending'),
 c.from('profiles').select('timezone').eq('id',uid).maybeSingle(),
 c.from('athlete_school_offers').select('college_id,status,decision_deadline').eq('athlete_user_id',uid),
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
 const moves=buildSmartNextMoves({colleges:active,coaches:coaches.data||[],interactions:activity,tasks:tasks.data||[],events:(events.data||[]).map((r:any)=>({... (Array.isArray(r.events)?r.events[0]:r.events),rsvp:r.status})).filter(r=>r.id),debriefEventIds:(debriefs.data||[]).map(r=>r.event_id),advisorRequests:(requests.data||[]).map(r=>({...r,advisorName:names.get(r.advisor_user_id)})),targetRelationshipRanks:normalizeTargetRanks(active,rankMap),offers:offerRows,timezone});
 return {moves,stage:outcome.stage,offerCount:outcome.offerCount,timezone};
}
