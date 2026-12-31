import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase-server";
import {createAdminClient} from "@/lib/supabase-admin";
export async function GET(){
 const c=await createClient();const{data:{user}}=await c.auth.getUser();
 if(!user)return NextResponse.json({error:"Sign in to check your access."},{status:401});
 const admin=createAdminClient();
 const {data:profile,error:profileError}=await admin.from("profiles").select("registration_status,account_status").eq("id",user.id).single();
 if(profileError||!profile)return NextResponse.json({error:"Could not check access."},{status:503});
 if(profile.account_status==="suspended")return NextResponse.json({error:"Account suspended."},{status:403});
 const {data:requests,error}=await admin.from("organization_join_requests").select("role,status,organization:organizations(name),team:teams(name)").eq("user_id",user.id).in("role",["advisor","admin","advisor_admin","advisor_team_admin","advisor_admin_team_admin"]).order("requested_at",{ascending:false});
 if(error)return NextResponse.json({error:"Could not check your requests."},{status:503});
 return NextResponse.json({active:profile.registration_status==="active",requests:(requests||[]).map((r:any)=>({role:r.role,status:r.status,organization:(Array.isArray(r.organization)?r.organization[0]:r.organization)?.name||"Organization",team:(Array.isArray(r.team)?r.team[0]:r.team)?.name||null}))},{headers:{"Cache-Control":"no-store"}});
}
