import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";
import { createAdminClient } from "@/lib/supabase-admin";
import { allowsAdvisorTeamSelection, allowsTeamAdminSelection, submittedAdvisorTeams, submittedTeamAdminTeams } from "@/lib/staff-invitation-teams";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const familyRoles = ["athlete", "parent"];
const staffRoles = ["admin", "advisor", "advisor_admin", "advisor_team_admin", "advisor_admin_team_admin"];
const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

function normalizeCode(value: string) {
  const raw = value.toUpperCase().replace(/[-\s]/g, "");
  return /^[A-HJ-NP-Z2-9]{10}$/.test(raw)
    ? `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`
    : null;
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") || "";
  const code = req.nextUrl.searchParams.get("code") || "";
  if (!token && !code) return fail("Enter a team signup code or open a team invitation link.");
  const admin = createAdminClient();
  let query = admin.from("organization_join_links")
    .select("id,organization_id,team_id,role,token,signup_code,requires_approval,active,preauthorized,expires_at,redeemed_at,redeemed_by,organization:organizations(name,branch_name),team:teams(name,age_group,archived_at)")
    .eq("active", true);
  if (token) {
    if (!uuid.test(token)) return fail("Invalid invitation link.");
    query = query.eq("token", token);
  } else {
    const normalized = normalizeCode(code);
    if (!normalized) return fail("Enter a valid Team Signup Code.");
    query = query.eq("role", "family").eq("signup_code", normalized);
  }
  const { data, error } = await query.maybeSingle();
  if (error) return fail("Could not check this invitation.", 500);
  if (!data || (data.team_id && (data.team as any)?.archived_at)) return fail("This team invitation is no longer active.", 404);
  const personalized=Boolean(data.preauthorized);
  if(personalized && data.expires_at && !data.redeemed_at && Date.parse(data.expires_at)<=Date.now()) return fail("This staff invitation has expired. Ask your administrator for a new one.",410);
  // Team choices are visible only to a verified, signed-in invitation recipient.
  let advisorTeams: {id:string;name:string}[] = [];
  let requestStatus: string | null = null;
  if (staffRoles.includes(data.role)) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if(personalized){
      if(data.expires_at && data.redeemed_at && (!user || data.redeemed_by!==user.id)) return fail("This staff invitation has already been used.",410);
    }
    if (user?.email_confirmed_at) {
      const { data: prior, error: priorError } = await admin.from("organization_join_requests")
        .select("status").eq("link_id",data.id).eq("user_id",user.id).maybeSingle();
      if (priorError) return fail("Could not check your access request.",500);
      requestStatus = prior?.status || null;
      if ((allowsAdvisorTeamSelection(data) || allowsTeamAdminSelection(data)) && !requestStatus) {
        const { data: teams, error: teamError } = await admin.from("teams").select("id,name")
          .eq("organization_id",data.organization_id).is("archived_at",null)
          .order("sort_order",{ascending:true,nullsFirst:false}).order("name");
        if (teamError) return fail("Could not load your organization's teams.",500);
        advisorTeams = teams || [];
      }
    }
  }
  const {preauthorized,expires_at,redeemed_at,redeemed_by,...publicData}=data;
  return NextResponse.json({ ...publicData, personalized, advisorTeams, requestStatus, team: data.team ? { name: (data.team as any).name, age_group: (data.team as any).age_group } : null },{headers:{"Cache-Control":"no-store"}});
}

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("Sign in or create an account first.", 401);
  if (!user.email_confirmed_at) return fail("Verify your email address before joining your team.", 403);
  const { token, advisorTeamIds, teamAdminTeamIds } = await req.json();
  if (!uuid.test(String(token || ""))) return fail("Invalid invitation link.");
  const admin = createAdminClient();
  const { data: link, error: linkError } = await admin.from("organization_join_links")
    .select("id,organization_id,team_id,role,requires_approval,preauthorized,expires_at,redeemed_at,redeemed_by")
    .eq("token", String(token)).eq("active", true).maybeSingle();
  if (linkError) return fail("Could not verify invitation.", 500);
  if (!link) return fail("This team invitation is no longer active.", 404);
  if (link.team_id) {
    const { data: team, error: teamError } = await admin.from("teams")
      .select("id").eq("id", link.team_id).eq("organization_id", link.organization_id)
      .is("archived_at", null).maybeSingle();
    if (teamError || !team) return fail("This team is no longer available.", 404);
  }
  const { data: profile, error: profileError } = await admin.from("profiles")
    .select("app_role,profile_completed_at").eq("id", user.id).maybeSingle();
  if (profileError || !profile) return fail("Complete account registration before joining.", 403);
  const accountRole = String(profile.app_role || "");
  // An existing Advisor/Coach can also be a parent on their single RLTNL account.
  // Shared team links never grant Advisor/Admin privileges.
  const familyRole = accountRole === "advisor" ? "parent" : accountRole;
  const isFamily = link.role === "family";
  const isStaff = staffRoles.includes(link.role);
  if (isFamily && (!link.team_id || !familyRoles.includes(familyRole))) {
    return fail("This team signup link is for Athlete and Parent/Guardian accounts only.", 403);
  }
  if (!isFamily && familyRoles.includes(link.role) && accountRole !== link.role) {
    return fail("This older invitation is for a different account type. Ask your team for the shared Team Signup Link.", 403);
  }
  if(isStaff && link.preauthorized){
    let selected:string[],adminTeams:string[];
    try{selected=submittedAdvisorTeams(link,advisorTeamIds);adminTeams=submittedTeamAdminTeams(link,teamAdminTeamIds)}catch(e){return fail(e instanceof Error?e.message:"Choose valid teams.")}
    const {data:result,error}=await admin.rpc("redeem_staff_invitation",{p_token:String(token),p_user:user.id,p_teams:selected,p_admin_teams:adminTeams});
    if(error){console.error("Staff invitation redemption failed:",error.code);return fail(error.code==="P0001"?error.message:"Could not accept the invitation. Please retry.",error.code==="P0001"?403:500);}
    if(result?.alreadyAccepted)return NextResponse.json({ok:true,pending:false,requestStatus:"approved",next:"/auth/callback"});
    const role=link.role==="advisor"?"advisor":"admin";
    const primary=accountRole==="parent"?"parent":accountRole==="athlete"?"athlete":"advisor";
    const view=profile.profile_completed_at?role:primary;
    const next=profile.profile_completed_at?(role==="admin"&&link.role!=="advisor_team_admin"?"/organization":"/advisors"):(primary==="parent"?"/parent/profile":primary==="athlete"?"/profile":"/advisors/profile");
    const response=NextResponse.json({ok:true,pending:false,role:view,next});
    response.cookies.set("rr-active-view",view,{path:"/",sameSite:"lax",maxAge:31536000,secure:req.nextUrl.protocol==="https:"});
    return response;
  }
  // Legacy reusable invitations still require manual review. No elevated access merely by possession of a URL.
  if (isStaff || link.requires_approval) {
    const {data:prior,error:priorError}=await admin.from("organization_join_requests").select("status").eq("link_id",link.id).eq("user_id",user.id).maybeSingle();
    if(priorError)return fail("Could not check your access request.",500);
    if(prior)return NextResponse.json({ok:true,pending:prior.status==="pending",requestStatus:prior.status});
    let selected:string[];
    try {
      selected = submittedAdvisorTeams(link,advisorTeamIds);
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Choose valid teams.");
    }
    if (selected.length) {
      const { data: teams, error: teamError } = await admin.from("teams").select("id")
        .eq("organization_id",link.organization_id).is("archived_at",null).in("id",selected);
      if (teamError) return fail("Could not verify selected teams.",500);
      if (teams?.length !== selected.length) return fail("One or more teams are no longer available in this organization.");
    }
    const {data:inserted,error} = await admin.from("organization_join_requests").upsert({
      link_id: link.id, organization_id: link.organization_id, team_id: link.team_id,
      user_id: user.id, role: link.role, advisor_team_ids:selected, status: "pending", requested_at: new Date().toISOString(),
    }, { onConflict: "link_id,user_id", ignoreDuplicates:true }).select("id").maybeSingle();
    if (error) return fail("Could not submit the staff access request.", 500);
    if(inserted){
      const {data:admins}=await admin.from("organization_members").select("user_id").eq("organization_id",link.organization_id).eq("role","admin").eq("status","active");
      const {data:teamAdmins}=link.team_id&&link.role==="advisor"?await admin.from("team_user_roles").select("user_id").eq("team_id",link.team_id).eq("role","admin").eq("status","active"):{data:[]};
      const recipients=[...new Set([...(admins||[]),...(teamAdmins||[])].map((r:any)=>r.user_id))].filter(id=>id!==user.id);
      if(recipients.length)await admin.from("notifications").insert(recipients.map(user_id=>({user_id,kind:"access_request",title:"Staff invitation awaiting approval",body:"A new RLTNL staff access request is ready for your review.",url:"/organization/setup?organizationId="+encodeURIComponent(link.organization_id)+"#access-requests",scheduled_for:new Date().toISOString()})));
    }
    return NextResponse.json({ ok: true, pending: true });
  }

  const role = isFamily ? familyRole : link.role;
  if (!familyRoles.includes(role)) return fail("This invitation cannot grant that role.", 403);
  if(role==="athlete"){
    const {data:orgMember,error:orgError}=await admin.from("organization_members")
      .select("status").eq("organization_id",link.organization_id).eq("user_id",user.id).maybeSingle();
    if(orgError)return fail("Could not verify your organization access.",500);
    if(orgMember&&orgMember.status!=="active")return fail("Your organization access is no longer active. Ask your administrator to restore it.",403);
  }
  const {data:priorTeamRole,error:priorRoleError}=await admin.from("team_user_roles").select("status").eq("team_id",link.team_id).eq("user_id",user.id).eq("role",role).maybeSingle();
  if(priorRoleError)return fail("Could not verify your team access.",500);
  if(priorTeamRole&&priorTeamRole.status!=="active")return fail("Your team access is no longer active. Ask your team administrator to restore it.",403);
  const { error: teamRoleError } = await admin.from("team_user_roles").upsert({
    team_id: link.team_id, user_id: user.id, role, status: "active",
    granted_at: new Date().toISOString(), revoked_at: null,
  }, { onConflict: "team_id,user_id,role" });
  if (teamRoleError) return fail("Could not add team membership.", 500);
  const { error: userRoleError } = await admin.from("user_roles")
    .upsert({ user_id: user.id, role }, { onConflict: "user_id,role" });
  if (userRoleError) return fail("Could not finish team membership.", 500);
  if (role === "athlete") {
    const { error: rosterError } = await admin.from("team_members")
      .upsert({ team_id: link.team_id, user_id: user.id }, { onConflict: "team_id,user_id" });
    if (rosterError) return fail("Could not add athlete to the team roster.", 500);
    // The verified athlete roster trigger creates the missing organization
    // membership, but never overrides a revoked or suspended membership.
    const {data:orgMember,error:orgError}=await admin.from("organization_members")
      .select("status").eq("organization_id",link.organization_id).eq("user_id",user.id).maybeSingle();
    if(orgError || !orgMember || orgMember.status!=="active")return fail("Could not establish active organization membership. Please contact your organization administrator.",403);
  }

  // A new registration becomes usable only after a real, active team
  // membership has been created. A staff approval request alone is not enough.
  const { error: activationError } = await admin.from("profiles")
    .update({ registration_status: "active" }).eq("id", user.id);
  if (activationError) return fail("Team access was added, but account activation could not be completed. Please retry.", 500);

  // A valid invitation must be redeemed before importing any organization history.
  if(role==="athlete"){
    const {error:claimError}=await supabase.rpc("claim_pending_player_records_for_current_user");
    if(claimError)console.error("Post-invitation history claim failed:",claimError.code);
  }

  let next: string;
  if (role === "parent") {
    const connectPath = `/parent/connect?team=${encodeURIComponent(String(link.team_id))}`;
    next = profile.profile_completed_at
      ? connectPath
      : `/parent/profile?next=${encodeURIComponent(connectPath)}`;
  } else {
    next = profile.profile_completed_at ? "/dashboard" : "/profile";
  }
  const response=NextResponse.json({
    ok: true, pending: false, role, teamId: link.team_id,
    organizationId: link.organization_id, next,
  });
  response.cookies.set("rr-active-view",role,{path:"/",sameSite:"lax",maxAge:31536000,secure:req.nextUrl.protocol==="https:"});
  return response;
}
