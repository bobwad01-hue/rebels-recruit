import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase-server';
import {createAdminClient} from '@/lib/supabase-admin';
export const dynamic='force-dynamic';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function GET(req:NextRequest){
 const c=await createClient(),{data:{user},error:authError}=await c.auth.getUser();
 if(authError||!user)return NextResponse.json({error:'Sign in again.'},{status:401});
 const id=req.nextUrl.searchParams.get('athlete')||'';
 if(!uuid.test(id))return NextResponse.json({error:'Invalid athlete.'},{status:400});
 const {data:access,error}=await c.from('parent_guardian_access').select('id').eq('parent_user_id',user.id).eq('athlete_user_id',id).eq('status','active').maybeSingle();
 if(error||!access)return NextResponse.json({error:'Access unavailable.'},{status:403});
 const rows:any[]=[];const admin=createAdminClient();
 for(let offset=0;;offset+=200){const r=await admin.from('athlete_school_offers').select('id,college_id,decision_deadline,colleges(name)').eq('athlete_user_id',id).eq('status','considering').eq('deadline_kind','fixed').not('decision_deadline','is',null).order('id').range(offset,offset+199);if(r.error)return NextResponse.json({error:'Deadlines unavailable.'},{status:500});rows.push(...(r.data||[]));if((r.data||[]).length<200)break}
 return NextResponse.json({items:rows.map(r=>({id:'offer:'+r.id,title:(Array.isArray(r.colleges)?r.colleges[0]?.name:r.colleges?.name)||'Offer',date:r.decision_deadline}))},{headers:{'Cache-Control':'private, no-store'}});
}
