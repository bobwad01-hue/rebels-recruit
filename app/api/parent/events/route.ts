import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase-server';
import {createAdminClient} from '@/lib/supabase-admin';
import {goingEventHistory} from '@/lib/event-workspace';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest){
 const c=await createClient(),{data:{user}}=await c.auth.getUser();
 if(!user)return NextResponse.json({error:'Sign in again.'},{status:401});
 const athleteId=req.nextUrl.searchParams.get('athleteId')||'',preview=req.nextUrl.searchParams.get('previewRole')==='parent';
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(athleteId))return NextResponse.json({error:'Invalid athlete.'},{status:400});
 if(preview){const {data:owner,error}=await c.from('platform_roles').select('role').eq('user_id',user.id).eq('role','super_owner').maybeSingle();if(error||!owner)return NextResponse.json({error:'Access unavailable.'},{status:403});const {data:target,error:targetError}=await c.from('user_roles').select('user_id').eq('user_id',athleteId).eq('role','athlete').maybeSingle();if(targetError||!target)return NextResponse.json({error:'Access unavailable.'},{status:403});}
 else{const {data:access,error}=await c.from('parent_guardian_access').select('id').eq('parent_user_id',user.id).eq('athlete_user_id',athleteId).eq('status','active').maybeSingle();if(error||!access)return NextResponse.json({error:'Access unavailable.'},{status:403});}
 const admin=createAdminClient();
 // Only this authorized athlete's linked event records; no broader event or team access.
 const rows:any[]=[],logs:any[]=[];
 for(let offset=0;;offset+=500){const result=await admin.from('athlete_events').select('id,status,event_id,events(id,name,date,type,location,college_id,registration_url,colleges(id,name,division,logo_url,website))').eq('athlete_user_id',athleteId).order('id').range(offset,offset+499);if(result.error)return NextResponse.json({error:'Event history unavailable.'},{status:500});rows.push(...(result.data||[]));if((result.data||[]).length<500)break;}
 for(let offset=0;;offset+=500){const result=await admin.from('audit_log').select('metadata,created_at,id').eq('actor_user_id',athleteId).eq('entity_type','organization_calendar_event_rsvp').order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+499);if(result.error)return NextResponse.json({error:'RSVP history unavailable.'},{status:500});logs.push(...(result.data||[]));if((result.data||[]).length<500)break;}
 // Include explicitly recorded debriefs even if no RSVP exists. Never infer attendance from an invitation.
 const linkedIds=new Set(rows.map(r=>String(r.event_id)));
 for(let offset=0;;offset+=500){const result=await admin.from('event_debriefs').select('event_id').eq('athlete_user_id',athleteId).order('id').range(offset,offset+499);if(result.error)return NextResponse.json({error:'Event debrief history unavailable.'},{status:500});const ids=[...new Set((result.data||[]).map(r=>String(r.event_id)))].filter(id=>!linkedIds.has(id));for(let i=0;i<ids.length;i+=100){const events=await admin.from('events').select('id,name,date,type,location,college_id,registration_url,colleges(id,name,division,logo_url,website)').in('id',ids.slice(i,i+100));if(events.error)return NextResponse.json({error:'Event history unavailable.'},{status:500});for(const event of events.data||[]){linkedIds.add(String(event.id));rows.push({event_id:event.id,status:null,events:event})}}if((result.data||[]).length<500)break;}
 return NextResponse.json(goingEventHistory(rows,logs),{headers:{'Cache-Control':'private, no-store'}});
}
