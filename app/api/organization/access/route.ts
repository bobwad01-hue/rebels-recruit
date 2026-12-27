import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@/lib/supabase-server";
import {createAdminClient} from "@/lib/supabase-admin";
import {setScopedRole} from "@/lib/access-role-grants";
import {approvedAdvisorTeams, staffInvitationGrantPlan} from "@/lib/staff-invitation-teams";

async function context(req:NextRequest){
 const supabase=await createClient();const{data:{user}}=await supabase.auth.getUser();if(!user)return null;
 const organizationId=req.nextUrl.searchParams.get("organizationId")||"";const admin=createAdminClient();
 const{data:owner}=await admin.from("platform_roles").select("role").eq("user_id",user.id).eq("role","super_owner").maybeSingle();
 if(owner)return{user,admin,organizationId,organizationAdmin:true,teamIds:null as string[]|null};
 const{data:member}=await admin.from("organization_members").select("id").eq("organization_id",organizationId).eq("user_id",user.id).eq("role","admin").eq("status","active").maybeSingle();
 if(member)return{user,admin,organizationId,organizationAdmin:true,teamIds:null as string[]|null};
 const{data:orgTeams}=await admin.from("teams").select("id").eq("organization_id",organizationId);
 const ids=(orgTeams||[]).map((x:any)=>String(x.id));
 const{data:teamAdmin}=ids.length?await admin.from("team_user_roles").select("team_id").eq("user_id",user.id).eq("role","admin").eq("status","active").in("team_id",ids):{data:[]};
 const teamIds=(teamAdmin||[]).map((x:any)=>String(x.team_id));
 if(!teamIds.length)return null;
 return{user,admin,organizationId,organizationAdmin:false,teamIds};
}
export async function GET(req:NextRequest){
 const c=await context(req);if(!c)return NextResponse.json({error:"Admin access is required."},{status:403});const{admin,organizationId}=c;
 let teamQuery=admin.from("teams").select("id,name,age_group,archived_at").eq("organization_id",organizationId);
 if(c.teamIds)teamQuery=teamQuery.in("id",c.teamIds);
 const{data:teams,error:teamError}=await teamQuery;
 if(teamError)return NextResponse.json({error:teamError.message},{status:500});
 const teamIds=(teams||[]).map((t:any)=>t.id);
 const [{data:roles,error:roleError},{data:teamRoles,error:teamRoleError},{data:teamMembers,error:teamMemberError},{data:requests,error:requestError}]=await Promise.all([
  c.organizationAdmin?admin.from("organization_user_roles").select("user_id,role,status").eq("organization_id",organizationId).eq("status","active"):Promise.resolve({data:[],error:null}),
  teamIds.length?admin.from("team_user_roles").select("team_id,user_id,role,status").in("team_id",teamIds).eq("status","active"):Promise.resolve({data:[],error:null}),
  teamIds.length?admin.from("team_members").select("team_id,user_id").in("team_id",teamIds):Promise.resolve({data:[],error:null}),
  c.organizationAdmin?admin.from("organization_join_requests").select("id,user_id,team_id,advisor_team_ids,role,status,requested_at").eq("organization_id",organizationId).eq("status","pending")
    :teamIds.length?admin.from("organization_join_requests").select("id,user_id,team_id,advisor_team_ids,role,status,requested_at").eq("organization_id",organizationId).eq("status","pending").in("team_id",teamIds)
    :Promise.resolve({data:[],error:null}),
 ]);
 for(const error of [roleError,teamRoleError,teamMemberError,requestError])if(error)return NextResponse.json({error:error.message},{status:500});
 const userIds=[...new Set([...(roles||[]).map((x:any)=>x.user_id),...(teamRoles||[]).map((x:any)=>x.user_id),...(teamMembers||[]).map((x:any)=>x.user_id),...(requests||[]).map((x:any)=>x.user_id)])];
 const{data:profiles,error:profileError}=userIds.length?await admin.from("profiles").select("id,full_name,email").in("id",userIds):{data:[],error:null};
 if(profileError)return NextResponse.json({error:profileError.message},{status:500});
 const byId=new Map((profiles||[]).map((p:any)=>[String(p.id),p]));
 const people=userIds.map(uid=>({user_id:uid,profile:byId.get(String(uid))||null,
  roles:[...new Set([...(roles||[]).filter((x:any)=>String(x.user_id)===uid).map((x:any)=>x.role),...(teamRoles||[]).filter((x:any)=>String(x.user_id)===uid).map((x:any)=>x.role),...(teamMembers||[]).filter((x:any)=>String(x.user_id)===uid).map(()=> "athlete")])],
  teamRoles:[...(teamRoles||[]).filter((x:any)=>String(x.user_id)===uid).map((x:any)=>({team_id:x.team_id,role:x.role})),...(teamMembers||[]).filter((x:any)=>String(x.user_id)===uid).map((x:any)=>({team_id:x.team_id,role:"athlete"}))],
 }));
 return NextResponse.json({people,teams:teams||[],requests:(requests||[]).map((x:any)=>({...x,profile:byId.get(String(x.user_id))||null}))});
}
export async function POST(req:NextRequest){
 const c=await context(req);if(!c)return NextResponse.json({error:"Admin access is required."},{status:403});const{user,admin,organizationId}=c;const body=await req.json();const action=String(body.action||"");
 if(!c.organizationAdmin&&action==="review"){const{data:reqRow}=await admin.from("organization_join_requests").select("team_id").eq("id",String(body.requestId||"")).maybeSingle();if(!reqRow?.team_id||!c.teamIds?.includes(String(reqRow.team_id)))return NextResponse.json({error:"That request is outside your team Admin scope."},{status:403});}
 if(!c.organizationAdmin&&action==="saveAccess"){const selected=Array.isArray(body.teamIds)?body.teamIds.map(String):[];if(String(body.role||"")==="admin"||selected.some((id:string)=>!c.teamIds?.includes(id)))return NextResponse.json({error:"Team Admins can manage access only for their assigned team(s). Organization Admin access is required for organization-wide roles."},{status:403});}
 if(action==="review"){
  const id=String(body.requestId||""),decision=String(body.decision||"");
  const{data:r,error:requestError}=await admin.from("organization_join_requests")
    .select("id,user_id,team_id,advisor_team_ids,role,link_id").eq("id",id).eq("organization_id",organizationId).eq("status","pending").maybeSingle();
  if(requestError)return NextResponse.json({error:requestError.message},{status:500});
  if(!r||!["approved","declined"].includes(decision))return NextResponse.json({error:"Pending request not found."},{status:404});
  if(!r.team_id&&!c.organizationAdmin)return NextResponse.json({error:"Organization Admin approval is required."},{status:403});
  if(r.user_id===user.id)return NextResponse.json({error:"You cannot approve or decline your own request."},{status:403});
  let approvedTeams:string[]=[];
  if(decision==="approved"){
    const {data:link,error:linkError}=await admin.from("organization_join_links").select("organization_id,team_id,role,active").eq("id",r.link_id).maybeSingle();
    if(linkError)return NextResponse.json({error:"Could not verify the invitation."},{status:500});
    if(!link||link.organization_id!==organizationId||link.team_id!==r.team_id||link.role!==r.role)return NextResponse.json({error:"The request no longer matches its invitation."},{status:409});
    if(!c.organizationAdmin&&r.role!=="advisor")return NextResponse.json({error:"Only Organization Admins can approve Admin access."},{status:403});
    let grants:ReturnType<typeof staffInvitationGrantPlan>;
    try{
      approvedTeams=approvedAdvisorTeams(r,r.advisor_team_ids||[],body.advisorTeamIds);
      grants=staffInvitationGrantPlan(r,approvedTeams);
    }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Invalid staff request."},{status:400});}
    const scopedTeams=[...new Set(grants.flatMap(g=>g.teamId?[g.teamId]:[]))];
    if(scopedTeams.length){
      const {data:activeTeams,error:teamsError}=await admin.from("teams").select("id").eq("organization_id",organizationId).is("archived_at",null).in("id",scopedTeams);
      if(teamsError)return NextResponse.json({error:"Could not verify requested teams."},{status:500});
      if(activeTeams?.length!==scopedTeams.length)return NextResponse.json({error:"One or more requested teams are no longer available. Deselect unavailable teams before approving."},{status:409});
    }
    try{
      for(const grant of grants)await setScopedRole(admin,{actorId:user.id,targetId:r.user_id,role:grant.role,enabled:true,...(grant.teamId?{teamId:grant.teamId}:{organizationId})});
    }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Could not grant staff access."},{status:500});}
    const{error:profileError}=await admin.from("profiles").update({
      advisor_account_type:"organization",commercial_status:"not_required",registration_status:"active",
    }).eq("id",r.user_id);
    if(profileError)return NextResponse.json({error:profileError.message},{status:500});
  }
  const{error:updateError}=await admin.from("organization_join_requests")
    .update({status:decision,reviewed_by:user.id,reviewed_at:new Date().toISOString(),...(decision==="approved"?{approved_advisor_team_ids:approvedTeams}:{})})
    .eq("id",id).eq("status","pending");
  if(updateError)return NextResponse.json({error:updateError.message},{status:500});
  await admin.from("notifications").insert({user_id:r.user_id,kind:"access_request",title:decision==="approved"?"RLTNL staff access approved":"Staff access request declined",body:decision==="approved"?"Your authorized staff access is ready. Open RLTNL to continue.":"Contact your organization administrator for assistance.",url:"/access-requests",scheduled_for:new Date().toISOString()});
  return NextResponse.json({ok:true});
 }
 if(action==="saveAccess"&&!c.organizationAdmin){
  const target=String(body.userId||""),role=String(body.role||""),enabled=body.enabled;
  const selected=Array.isArray(body.teamIds)?body.teamIds.map(String):[];
  if(!target||!["advisor","athlete","parent"].includes(role)||typeof enabled!=="boolean")
    return NextResponse.json({error:"Choose an eligible team role."},{status:400});
  if(selected.some((id:string)=>!c.teamIds?.includes(id))||(enabled&&!selected.length))
    return NextResponse.json({error:"Select one or more teams you administer."},{status:403});
  try{
    for(const teamId of c.teamIds||[]){
      const desired=enabled&&selected.includes(teamId);
      const {data:existing,error}=await admin.from("team_user_roles").select("status")
        .eq("team_id",teamId).eq("user_id",target).eq("role",role).maybeSingle();
      if(error)throw new Error(error.message);
      if((existing?.status==="active")===desired)continue;
      await setScopedRole(admin,{actorId:user.id,targetId:target,teamId,role:role as "advisor"|"athlete"|"parent",enabled:desired});
    }
    return NextResponse.json({ok:true});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Could not update team access."},{status:500})}
 }
 if(action==="saveAccess"){
  const target=String(body.userId||""),role=String(body.role||""),enabled=Boolean(body.enabled),selected=Array.isArray(body.teamIds)?body.teamIds.map(String):[];
  if(!target||!["admin","advisor","athlete","parent"].includes(role))return NextResponse.json({error:"Person and role are required."},{status:400});
  if(enabled)await admin.from("organization_user_roles").upsert({organization_id:organizationId,user_id:target,role,status:"active",granted_by:user.id,granted_at:new Date().toISOString(),revoked_at:null},{onConflict:"organization_id,user_id,role"});
  else await admin.from("organization_user_roles").update({status:"revoked",revoked_at:new Date().toISOString()}).eq("organization_id",organizationId).eq("user_id",target).eq("role",role);
  if(role!=="admin"){
   const{data:orgTeams}=await admin.from("teams").select("id").eq("organization_id",organizationId);const ids=(orgTeams||[]).map((t:any)=>t.id);
   if(ids.length)await admin.from("team_user_roles").update({status:"revoked",revoked_at:new Date().toISOString()}).eq("user_id",target).eq("role",role).in("team_id",ids);
   if(enabled)for(const teamId of selected){if(ids.includes(teamId))await admin.from("team_user_roles").upsert({team_id:teamId,user_id:target,role,status:"active",granted_by:user.id,granted_at:new Date().toISOString(),revoked_at:null},{onConflict:"team_id,user_id,role"});}
  }
  if(enabled){
    await admin.from("user_roles").upsert({user_id:target,role},{onConflict:"user_id,role"});
    const {error:activationError}=await admin.from("profiles").update({registration_status:"active"}).eq("id",target);
    if(activationError)return NextResponse.json({error:"Account access was granted but activation could not be completed."},{status:500});
  }
  return NextResponse.json({ok:true});
 }
 return NextResponse.json({error:"Unknown action."},{status:400});
}