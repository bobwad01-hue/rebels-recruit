import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase-server';
import {createAdminClient} from '@/lib/supabase-admin';
import {resolveStaffOrganizationContext} from '@/lib/owner-preview';
import {resolveStaffAthleteScope} from '@/lib/staff-athlete-scope';
export const dynamic='force-dynamic';
// Only calendar RSVP metadata for the active Advisor's authorized athletes.
// Detailed event data remains read through the session-scoped client.
export async function GET(req:NextRequest){
 const c=await createClient(),{data:{user}}=await c.auth.getUser();
 if(!user)return NextResponse.json({error:'Sign in again.'},{status:401});
 try{
 const ctx=await resolveStaffOrganizationContext(c,user.id,req.nextUrl.searchParams);
 if(req.nextUrl.searchParams.has('previewRole')&&!ctx?.preview)return NextResponse.json({error:'Preview unavailable.'},{status:403});
 const scope=await resolveStaffAthleteScope(c,user.id,ctx,'advisor');
 if(scope.role!=='advisor')return NextResponse.json({error:'Advisor access unavailable.'},{status:403});
 const links:Record<string,string>={},legacy:any[]=[],seen=new Set<string>();
 if(!scope.ids.length||!ctx?.organization_id)return NextResponse.json({links,legacy},{headers:{'Cache-Control':'private, no-store'}});
 const admin=createAdminClient();
 for(let offset=0;;offset+=500){
 const result=await admin.from('audit_log').select('actor_user_id,metadata,created_at,id').eq('organization_id',ctx.organization_id).eq('entity_type','organization_calendar_event_rsvp').in('actor_user_id',scope.ids).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+499);
 if(result.error)throw result.error;
 for(const row of result.data||[]){const m=(row.metadata||{}) as any,id=String(m.event_id||''),key=row.actor_user_id+':'+id;if(!id.startsWith('google:')||seen.has(key))continue;seen.add(key);if(m.local_event_id)links[row.actor_user_id+':'+String(m.local_event_id)]=id;else if(m.status==='going'&&m.event_name&&/^\d{4}-\d{2}-\d{2}$/.test(String(m.event_date||'')))legacy.push({athleteId:row.actor_user_id,event:{id,name:String(m.event_name),date:String(m.event_date),type:'College Camp'}})}
 if((result.data||[]).length<500)break;
 }
 return NextResponse.json({links,legacy},{headers:{'Cache-Control':'private, no-store'}});
 }catch{return NextResponse.json({error:'Calendar RSVP history unavailable.'},{status:403})}
}
