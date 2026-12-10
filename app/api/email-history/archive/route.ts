import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase-server';
import {createAdminClient} from '@/lib/supabase-admin';

export async function POST(request:Request){
 const supabase=await createClient();
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError||!user)return NextResponse.json({error:'Please sign in again.'},{status:401});
 const body=await request.json().catch(()=>null);
 if(!body||typeof body.archived!=='boolean'||typeof body.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id))return NextResponse.json({error:'Invalid archive request.'},{status:400});
 const admin=createAdminClient();
 const {data:activity,error:lookupError}=await admin.from('interactions').select('id,type').eq('id',body.id).eq('athlete_user_id',user.id).maybeSingle();
 if(lookupError)return NextResponse.json({error:'Unable to verify conversation.'},{status:500});
 if(!activity||!/^(Imported )?Email (Sent|Received)$/i.test(activity.type))return NextResponse.json({error:'Conversation not found.'},{status:404});
 const result=body.archived
  ?await admin.from('email_history_archives').upsert({interaction_id:activity.id,athlete_user_id:user.id},{onConflict:'interaction_id',ignoreDuplicates:true})
  :await admin.from('email_history_archives').delete().eq('interaction_id',activity.id).eq('athlete_user_id',user.id);
 if(result.error)return NextResponse.json({error:'Unable to update the archive. Please try again.'},{status:500});
 return NextResponse.json({ok:true});
}
