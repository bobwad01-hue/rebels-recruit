import { randomBytes,randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";
import { createAdminClient } from "@/lib/supabase-admin";
import { setScopedRole } from "@/lib/access-role-grants";

function code() {
  return randomBytes(5).toString("hex").toUpperCase();
}
const FAMILY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function familySignupCode() {
  const bytes = randomBytes(10);
  const chars = Array.from(bytes, byte => FAMILY_ALPHABET[byte % FAMILY_ALPHABET.length]).join("");
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8)}`;
}
async function viewer() {
  const c = await createClient();
  const {
    data: { user },
  } = await c.auth.getUser();
  if (!user) return null;
  return user;
}
async function managed(admin: any, userId: string, organizationId?: string) {
  const { data: platform } = await admin.from("platform_roles").select("role").eq("user_id", userId).eq("role", "super_owner").maybeSingle();
  if (platform) {
    let q = admin.from("organizations").select("id");
    if (organizationId) q = q.eq("id", organizationId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data || []).map((x:any)=>({organization_id:x.id}));
  }
  let q = admin.from("organization_members").select("organization_id").eq("user_id", userId).eq("role", "admin").eq("status", "active");
  if (organizationId) q = q.eq("organization_id", organizationId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  if((data||[]).length)return (data||[]).map((x:any)=>({...x,organization_admin:true,team_ids:null}));
  let teamsQ=admin.from("teams").select("id,organization_id");
  if(organizationId)teamsQ=teamsQ.eq("organization_id",organizationId);
  const{data:teams,error:teamError}=await teamsQ;if(teamError)throw new Error(teamError.message);
  const ids=(teams||[]).map((x:any)=>x.id);if(!ids.length)return [];
  const{data:teamRoles,error:roleError}=await admin.from("team_user_roles").select("team_id").eq("user_id",userId).eq("role","admin").eq("status","active").in("team_id",ids);if(roleError)throw new Error(roleError.message);
  const byOrg=new Map<string,string[]>();for(const r of teamRoles||[]){const t=(teams||[]).find((x:any)=>x.id===r.team_id);if(t){const a=byOrg.get(t.organization_id)||[];a.push(t.id);byOrg.set(t.organization_id,a)}}
  return [...byOrg.entries()].map(([organization_id,team_ids])=>({organization_id,organization_admin:false,team_ids}));
}
async function uniqueCode(admin: any) {
  for (let i = 0; i < 5; i++) {
    const joinCode = code();
    const { data } = await admin
      .from("organizations")
      .select("id")
      .eq("join_code", joinCode)
      .maybeSingle();
    if (!data) return joinCode;
  }
  throw new Error("Could not generate a unique organization code. Try again.");
}
function inferredAge(name:string,ageGroup?:string|null){
  const source=`${ageGroup||""} ${name||""}`.trim();
  const m=source.match(/(?:^|\s)(1[0-9]|[8-9])\s*u?\b/i);
  return m?Number(m[1]):0;
}
function teamRank(team:any,type:string){
  const name=String(team.name||"").toLowerCase(),age=inferredAge(name,team.age_group);
  if(type==="high_school"){
    const level=name.includes("varsity")&&!name.includes("junior")?400:name.includes("junior varsity")||/\bjv\b/.test(name)?300:name.includes("c-team")||name.includes("c team")?200:name.includes("freshman")?100:0;
    return [level,0,String(team.name||"")];
  }
  const label=/\bpremier\b/.test(name)?90:/\bplatinum\b/.test(name)?85:/\bnational\b/.test(name)?80:/\bgold\b/.test(name)?70:/\bregional\b/.test(name)?60:/\b[a]\b/.test(name)||new RegExp(`\\b${age}a\\b`).test(name)?50:/\b[b]\b/.test(name)||new RegExp(`\\b${age}b\\b`).test(name)?40:10;
  return [age,label,String(team.name||"")];
}
function smartSort(teams:any[],type:string){
  return [...teams].sort((a,b)=>{const A=teamRank(a,type),B=teamRank(b,type);return Number(B[0])-Number(A[0])||Number(B[1])-Number(A[1])||String(A[2]).localeCompare(String(B[2]));});
}
async function applySmartOrder(admin:any,organizationId:string,type:string){
  const {data:teams,error}=await admin.from("teams").select("id,name,age_group,archived_at").eq("organization_id",organizationId).is("archived_at",null);
  if(error)throw new Error(error.message);
  const sorted=smartSort(teams||[],type);
  for(let i=0;i<sorted.length;i++){const {error:e}=await admin.from("teams").update({sort_order:(i+1)*10}).eq("id",sorted[i].id);if(e)throw new Error(e.message);}
}


export async function GET() {
  const user = await viewer();
  if (!user)
    return NextResponse.json(
      { error: "Please sign in again." },
      { status: 401 },
    );
  const admin = createAdminClient();
  try {
    const memberships = await managed(admin, user.id);
    const {data:platformOwner}=await admin.from("platform_roles").select("role").eq("user_id",user.id).eq("role","super_owner").maybeSingle();
    const ids: string[] = memberships.map((m: any) => String(m.organization_id));const scopeByOrg=new Map(memberships.map((m:any)=>[String(m.organization_id),m]));
    if (!ids.length) return NextResponse.json({ organizations: [], canCreate: !!platformOwner });
    const { data: organizations, error } = await admin
      .from("organizations")
      .select(
        "id,name,branch_name,city,state,join_code,organization_type,teams(id,name,age_group,archived_at,sort_order),organization_members(user_id,role,status,organization_view_access)",
      )
      .in("id", ids)
      .order("name");
    if (error) throw new Error(error.message);
    const teamIds=[...new Set<string>((organizations||[]).flatMap((o:any)=>(o.teams||[]).filter((t:any)=>{const scope:any=scopeByOrg.get(String(o.id));return scope?.organization_admin!==false||scope?.team_ids?.includes(String(t.id))}).map((t:any)=>t.id)))];
    const orgAdminIds=ids.filter(id=>(scopeByOrg.get(String(id)) as any)?.organization_admin!==false);
    const [membersResult,teamRolesResult,orgRolesResult]=await Promise.all([
      teamIds.length?admin.from("team_members").select("team_id,user_id").in("team_id",teamIds):Promise.resolve({data:[] as any[],error:null}),
      teamIds.length?admin.from("team_user_roles").select("team_id,user_id,role,status").in("team_id",teamIds).eq("status","active"):Promise.resolve({data:[] as any[],error:null}),
      orgAdminIds.length?admin.from("organization_user_roles").select("organization_id,user_id,role,status").in("organization_id",orgAdminIds).eq("status","active"):Promise.resolve({data:[] as any[],error:null})
    ]);
    if(membersResult.error||teamRolesResult.error||orgRolesResult.error)throw Error("Could not load the scoped onboarding roster.");
    const teamMembers=membersResult.data||[],teamRoles=teamRolesResult.data||[],orgRoles=orgRolesResult.data||[];
    const scopedAthleteIds=[...new Set<string>([...teamMembers.map((m:any)=>m.user_id),...teamRoles.filter((r:any)=>r.role==="athlete").map((r:any)=>r.user_id)])];
    const {data:parentLinks,error:parentError}=scopedAthleteIds.length?await admin.from("parent_guardian_access").select("parent_user_id,athlete_user_id,status").eq("status","active").in("athlete_user_id",scopedAthleteIds):{data:[],error:null};
    if(parentError)throw Error("Could not load approved parent connections.");
    const allUserIds=[...new Set<string>([...(organizations||[]).filter((o:any)=>orgAdminIds.includes(o.id)).flatMap((o:any)=>(o.organization_members||[]).map((m:any)=>m.user_id)),...teamMembers.map((x:any)=>x.user_id),...teamRoles.map((x:any)=>x.user_id),...(parentLinks||[]).flatMap((x:any)=>[x.parent_user_id,x.athlete_user_id])])];
    const {data:staffProfiles,error:staffProfileError}=allUserIds.length?await admin.from("profiles").select("id,full_name,email,profile_completed_at").in("id",allUserIds):{data:[] as any[],error:null};
    if(staffProfileError)throw Error("Could not load member profile status.");
    const {data:staffInvites}=ids.length?await admin.from("organization_staff_invites").select("id,organization_id,email,role,organization_view_access,status,invited_at,invite_token").in("organization_id",ids).eq("status","pending"):{data:[] as any[]};
    const staffById=new Map((staffProfiles||[]).map((p:any)=>[String(p.id),p]));
    return NextResponse.json({
      canCreate: !!platformOwner,
      organizations: (organizations || []).map((o: any) => ({
        ...o,
        organization_members: undefined,
        teams: (o.teams || []).filter((t:any)=>{const scope:any=scopeByOrg.get(String(o.id));return scope?.organization_admin!==false||scope?.team_ids?.includes(String(t.id))}).sort((a: any, b: any) =>
          (Number(a.sort_order ?? 999999) - Number(b.sort_order ?? 999999)) || String(a.name).localeCompare(String(b.name)),
        ),
        canManageStaff: (scopeByOrg.get(String(o.id)) as any)?.organization_admin !== false,
        staff: (scopeByOrg.get(String(o.id)) as any)?.organization_admin===false?[]:
          [...new Set([
            ...(o.organization_members||[]).filter((m:any)=>["admin","advisor"].includes(m.role)&&m.status==="active").map((m:any)=>String(m.user_id)),
            ...(teamRoles||[]).filter((r:any)=>r.role==="admin"&&(o.teams||[]).some((t:any)=>t.id===r.team_id)).map((r:any)=>String(r.user_id)),
          ])].map((uid:string)=>{
            const member=(o.organization_members||[]).find((m:any)=>String(m.user_id)===uid&&m.status==="active");
            const canonical=(orgRoles||[]).filter((r:any)=>r.organization_id===o.id&&String(r.user_id)===uid).map((r:any)=>r.role);
            return {
              user_id:uid,profile:staffById.get(uid)||null,
              roles:[...new Set([...canonical,...(member&&["admin","advisor"].includes(member.role)?[member.role]:[])])],
              teamAdminTeamIds:(teamRoles||[]).filter((r:any)=>String(r.user_id)===uid&&r.role==="admin"&&(o.teams||[]).some((t:any)=>t.id===r.team_id)).map((r:any)=>r.team_id),
            };
          }),
        roster: (o.teams||[]).filter((t:any)=>{const scope:any=scopeByOrg.get(String(o.id));return scope?.organization_admin!==false||scope?.team_ids?.includes(String(t.id))}).map((t:any)=>({teamId:t.id,members:[...(teamMembers||[]).filter((x:any)=>x.team_id===t.id).map((x:any)=>({userId:x.user_id,role:"athlete"})),...(teamRoles||[]).filter((x:any)=>x.team_id===t.id).map((x:any)=>({userId:x.user_id,role:x.role}))].filter((x:any,i:number,a:any[])=>a.findIndex((y:any)=>y.userId===x.userId&&y.role===x.role)===i).map((x:any)=>({...x,profile:staffById.get(String(x.userId))||null,linkedAthletes:x.role==="parent"?(parentLinks||[]).filter((p:any)=>p.parent_user_id===x.userId&&((teamMembers||[]).some((a:any)=>a.team_id===t.id&&a.user_id===p.athlete_user_id)||(teamRoles||[]).some((a:any)=>a.team_id===t.id&&a.user_id===p.athlete_user_id&&a.role==="athlete"))).map((p:any)=>({id:p.athlete_user_id,name:staffById.get(String(p.athlete_user_id))?.full_name||"Athlete"})):[]}))})),
        staffInvites:(scopeByOrg.get(String(o.id)) as any)?.organization_admin===false?[]:(staffInvites||[]).filter((i:any)=>i.organization_id===o.id),
      })),
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not load organization setup.",
      },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  const user = await viewer();
  if (!user)
    return NextResponse.json(
      { error: "Please sign in again." },
      { status: 401 },
    );
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const action = String(body?.action || ""),
    admin = createAdminClient();
  try {
    if (action === "create") {
      const { data: platformOwner } = await admin.from("platform_roles").select("role").eq("user_id", user.id).eq("role", "super_owner").maybeSingle();
      if (!platformOwner)
        return NextResponse.json(
          { error: "Only the Rebels Recruit Super Owner can create an organization." },
          { status: 403 },
        );
      const name = String(body.name || "").trim(),
        branchName = String(body.branchName || "").trim() || null,
        city = String(body.city || "").trim(),
        state = String(body.state || "")
          .trim()
          .toUpperCase(),
        organizationType = ["travel_club","high_school"].includes(String(body.organizationType||"")) ? String(body.organizationType) : null;
      if (!name || !city || !state)
        return NextResponse.json(
          { error: "Organization, city and state are required." },
          { status: 400 },
        );
      const joinCode = await uniqueCode(admin);
      const { data: organization, error } = await admin
        .from("organizations")
        .insert({
          name,
          branch_name: branchName,
          city,
          state,
          join_code: joinCode,
          organization_type: organizationType,
        })
        .select("id,name,branch_name,city,state,join_code,organization_type")
        .single();
      if (error) throw new Error(error.message);
      const { data: platformRole } = await admin.from("platform_roles").select("role").eq("user_id", user.id).eq("role", "super_owner").maybeSingle();
      if (!platformRole) {
        const { error: memberError } = await admin
          .from("organization_members")
          .insert({
            organization_id: organization.id,
            user_id: user.id,
            role: "admin",
            status: "active",
            joined_at: new Date().toISOString(),
          });
        if (memberError) throw new Error(memberError.message);
      }
      return NextResponse.json({ ok: true, organization });
    }
    const organizationId = String(body.organizationId || "");
    const access=organizationId?await managed(admin,user.id,organizationId):[];
    const scope:any=access[0]||null;
    if (
      !organizationId ||
      !access.length
    )
      return NextResponse.json(
        { error: "Admin access is required for this organization." },
        { status: 403 },
      );
    if(action==="rotateTeamSignup"){
      const teamId=String(body.teamId||""),linkId=String(body.linkId||"");
      if(!/^[0-9a-f-]{36}$/i.test(teamId)||!/^[0-9a-f-]{36}$/i.test(linkId))return NextResponse.json({error:"Select a valid team signup link."},{status:400});
      if(scope?.organization_admin===false&&!scope?.team_ids?.includes(teamId))return NextResponse.json({error:"You can only replace links for your assigned teams."},{status:403});
      const{data:team,error:teamError}=await admin.from("teams").select("id").eq("id",teamId).eq("organization_id",organizationId).is("archived_at",null).maybeSingle();
      if(teamError||!team)return NextResponse.json({error:"Active team not found."},{status:404});
      // Replace the existing family token and code in one update; memberships are untouched.
      const{data:rotated,error:rotateError}=await admin.from("organization_join_links").update({token:randomUUID(),signup_code:familySignupCode()}).eq("id",linkId).eq("organization_id",organizationId).eq("team_id",teamId).eq("role","family").eq("active",true).select("id").maybeSingle();
      if(rotateError)throw Error(rotateError.message);
      if(!rotated)return NextResponse.json({error:"Active family signup link not found."},{status:404});
      return NextResponse.json({ok:true});
    }
    if (action === "listPreapprovedStaffInvites" || action === "revokePreapprovedStaffInvite") {
      if(scope?.organization_admin===false) return NextResponse.json({error:"Organization Admin access is required."},{status:403});
      if(action==="revokePreapprovedStaffInvite"){
        const {data,error}=await admin.from("organization_join_links").update({active:false})
          .eq("id",String(body.inviteId||"")).eq("organization_id",organizationId).eq("preauthorized",true).eq("active",true).is("redeemed_at",null).select("id").maybeSingle();
        if(error||!data)return NextResponse.json({error:"This invitation is no longer active."},{status:409});
      }
      const {data,error}=await admin.from("organization_join_links").select("id,role,created_at,expires_at")
        .eq("organization_id",organizationId).eq("preauthorized",true).eq("active",true).is("redeemed_at",null).or("expires_at.is.null,expires_at.gt."+new Date().toISOString()).order("created_at",{ascending:false});
      if(error)throw new Error("Could not load pending invitations.");
      return NextResponse.json({ok:true,invites:data||[]});
    }
    if (action === "getReusableStaffInvite") {
      if(scope?.organization_admin===false || !user.email_confirmed_at) return NextResponse.json({error:"Verified Organization Admin access is required."},{status:403});
      const role=String(body.role||"");
      if(!["advisor","admin","advisor_admin","advisor_admin_team_admin"].includes(role)) return NextResponse.json({error:"Choose a valid staff role."},{status:400});
      const {data:invite,error:inviteError}=await admin.rpc("get_or_create_reusable_staff_invite",{p_organization:organizationId,p_role:role,p_actor:user.id});
      if(inviteError||!invite?.token) return NextResponse.json({error:inviteError?.code==="P0001"?inviteError.message:"Could not create the staff invitation."},{status:inviteError?.code==="P0001"?403:500});
      const appUrl=(process.env.NEXT_PUBLIC_APP_URL||"https://www.rltnl.com").replace(/\/$/,"");
      return NextResponse.json({ok:true,url:appUrl+"/join/"+encodeURIComponent(invite.token)});
    }
    // Keep the prior action available for already-open clients. New UI uses reusable links.
    if (action === "createPersonalizedStaffInvite") {
      if (scope?.organization_admin === false || !user.email_confirmed_at) return NextResponse.json({error:"Verified Organization Admin access is required."},{status:403});
      const {data:issuer,error:issuerError}=await admin.from("profiles").select("account_status,registration_status").eq("id",user.id).single();
      if(issuerError || issuer?.account_status!=="active" || issuer?.registration_status!=="active") return NextResponse.json({error:"Active administrator access is required."},{status:403});
      const role=String(body.role||"");
      if(!["advisor","admin","advisor_admin"].includes(role)) return NextResponse.json({error:"Choose a valid staff role."},{status:400});
      const {data:invite,error:inviteError}=await admin.from("organization_join_links").insert({
        organization_id:organizationId,team_id:null,role,created_by:user.id,requires_approval:false,
        preauthorized:true,expires_at:new Date(Date.now()+7*86400000).toISOString(),
      }).select("token,expires_at").single();
      if(inviteError||!invite) throw new Error("Could not create the staff invitation.");
      const appUrl=(process.env.NEXT_PUBLIC_APP_URL||"https://www.rltnl.com").replace(/\/$/,"");
      return NextResponse.json({ok:true,url:appUrl+"/join/"+encodeURIComponent(invite.token),expiresAt:invite.expires_at});
    }
    if (action === "getJoinLinks") {
      const {data:organization,error:orgError}=await admin.from("organizations").select("id,name,teams(id,name,age_group,archived_at)").eq("id",organizationId).single();
      if(orgError)throw new Error(orgError.message);
      const visibleTeams=(organization?.teams||[]).filter((t:any)=>!t.archived_at&&(scope?.organization_admin!==false||scope?.team_ids?.includes(String(t.id))));
      // One family link per team. Advisor links remain separate and require Admin approval.
      const scopes=[
        ...(scope?.organization_admin===false?[]:["advisor","admin","advisor_admin"].map(role=>({
          role,teamId:null,requiresApproval:true,
        }))),
        ...visibleTeams.flatMap((t:any)=>[
          {role:"family",teamId:t.id,requiresApproval:false},
          {role:"advisor",teamId:t.id,requiresApproval:true},
        ]),
      ];
      for(const linkScope of scopes){
        let existingQuery=admin.from("organization_join_links")
          .select("id,requires_approval,signup_code").eq("organization_id",organizationId)
          .eq("role",linkScope.role).eq("active",true).eq("preauthorized",false);
        existingQuery=linkScope.teamId
          ?existingQuery.eq("team_id",linkScope.teamId)
          :existingQuery.is("team_id",null);
        const {data:existing,error:lookupError}=await existingQuery.maybeSingle();
        if(lookupError)throw new Error(lookupError.message);
        if(!existing){
          const {error:insertError}=await admin.from("organization_join_links").insert({
            organization_id:organizationId,team_id:linkScope.teamId,role:linkScope.role,
            requires_approval:linkScope.requiresApproval,created_by:user.id,
            ...(linkScope.role==="family"?{signup_code:familySignupCode()}:{}),
          });
          if(insertError)throw new Error(insertError.message);
        }else if(linkScope.role==="family"&&!existing.signup_code){
          const {error:updateError}=await admin.from("organization_join_links")
            .update({signup_code:familySignupCode()}).eq("id",existing.id);
          if(updateError)throw new Error(updateError.message);
        }else if(["advisor","admin","advisor_admin"].includes(linkScope.role)&&!existing.requires_approval){
          const {error:updateError}=await admin.from("organization_join_links")
            .update({requires_approval:true}).eq("id",existing.id);
          if(updateError)throw new Error(updateError.message);
        }
      }
      const ids=visibleTeams.map((t:any)=>t.id);
      const {data:links,error}=await admin.from("organization_join_links")
        .select("id,team_id,role,token,signup_code,requires_approval,active,created_at")
        .eq("organization_id",organizationId).eq("active",true).eq("preauthorized",false).in("role",["family","advisor","admin","advisor_admin"]);
      if(error)throw new Error(error.message);
      const visible=(links||[]).filter((x:any)=>x.team_id
        ? ids.includes(x.team_id)&&["family","advisor"].includes(x.role)
        : scope?.organization_admin!==false&&["advisor","admin","advisor_admin"].includes(x.role));
      const appUrl=(process.env.NEXT_PUBLIC_APP_URL||"https://www.rltnl.com").replace(/\/$/,"");
      return NextResponse.json({ok:true,links:visible.map((x:any)=>({
        ...x,url:x.role==="family"?`${appUrl}/signup?join_token=${x.token}`:`${appUrl}/join/${x.token}`,
      }))});
    }
    if (action === "setTeamAdminTeams") {
      if (scope?.organization_admin === false)
        return NextResponse.json({ error: "Only Organization Admins can assign Team Admins." }, { status: 403 });
      const targetId = String(body.userId || "");
      const requested = Array.isArray(body.teamIds) ? body.teamIds.map(String) : [];
      if (!/^[0-9a-f-]{36}$/i.test(targetId) || new Set(requested).size !== requested.length)
        return NextResponse.json({ error: "Choose a valid staff member and team assignments." }, { status: 400 });
      const { data: member, error: memberError } = await admin.from("organization_members")
        .select("id").eq("organization_id", organizationId).eq("user_id", targetId)
        .eq("status", "active").in("role", ["admin", "advisor"]).maybeSingle();
      if (memberError) throw new Error(memberError.message);
      if (!member) {
        const {data:existingTeamAdmin,error:teamAdminError}=await admin.from("team_user_roles")
          .select("team_id").eq("user_id",targetId).eq("role","admin").eq("status","active");
        if(teamAdminError)throw new Error(teamAdminError.message);
        const {data:orgTeamIds,error:orgTeamError}=await admin.from("teams")
          .select("id").eq("organization_id",organizationId);
        if(orgTeamError)throw new Error(orgTeamError.message);
        const ids=new Set((orgTeamIds||[]).map((t:any)=>t.id));
        if(!(existingTeamAdmin||[]).some((t:any)=>ids.has(t.team_id)))
          return NextResponse.json({ error: "Choose an existing organization staff member or Team Admin." }, { status: 404 });
      }
      const { data: orgTeams, error: teamError } = await admin.from("teams")
        .select("id,archived_at").eq("organization_id", organizationId);
      if (teamError) throw new Error(teamError.message);
      const activeIds = (orgTeams || []).filter((t:any) => !t.archived_at).map((t:any) => String(t.id));
      if (requested.some((id:string) => !activeIds.includes(id)))
        return NextResponse.json({ error: "Every selected team must belong to this organization and be active." }, { status: 400 });
      const { data: current, error: currentError } = activeIds.length
        ? await admin.from("team_user_roles").select("team_id").eq("user_id", targetId)
            .eq("role", "admin").eq("status", "active").in("team_id", activeIds)
        : { data: [], error: null };
      if (currentError) throw new Error(currentError.message);
      const old = new Set((current || []).map((x:any) => String(x.team_id)));
      const next = new Set(requested);
      for (const teamId of activeIds) {
        if (old.has(teamId) === next.has(teamId)) continue;
        await setScopedRole(admin, {
          actorId: user.id, targetId, teamId, role: "admin", enabled: next.has(teamId),
        });
      }
      return NextResponse.json({ ok: true });
    }
    if(scope?.organization_admin===false&&!["getJoinLinks","manageUserRole","setTeamAccess"].includes(action))return NextResponse.json({error:"Organization Admin access is required for that action."},{status:403});
    if (action === "manageUserRole") {
      const target=String(body.userId||""),role=String(body.role||""),enabled=Boolean(body.enabled),teamIds=Array.isArray(body.teamIds)?body.teamIds.map(String):[];
      if(!target||!["admin","advisor","athlete","parent"].includes(role))return NextResponse.json({error:"Person and role are required."},{status:400});
      if(scope?.organization_admin===false){
        if(role==="admin")return NextResponse.json({error:"Only an Organization Admin can assign Team Admin access."},{status:403});
        if(!teamIds.length||teamIds.some((id:string)=>!scope.team_ids?.includes(id)))return NextResponse.json({error:"Team Admins can manage roles only inside their assigned team(s)."},{status:403});
        for(const teamId of scope.team_ids||[])await admin.from("team_user_roles").update({status:"revoked",revoked_at:new Date().toISOString()}).eq("user_id",target).eq("role",role).eq("team_id",teamId);
        if(enabled)for(const teamId of teamIds)await admin.from("team_user_roles").upsert({team_id:teamId,user_id:target,role,status:"active",granted_by:user.id,granted_at:new Date().toISOString(),revoked_at:null},{onConflict:"team_id,user_id,role"});
        if(enabled){
          await admin.from("user_roles").upsert({user_id:target,role},{onConflict:"user_id,role"});
          const {error:activationError}=await admin.from("profiles").update({registration_status:"active"}).eq("id",target);
          if(activationError)throw new Error(activationError.message);
        }
        return NextResponse.json({ok:true});
      }
      if(enabled)await admin.from("organization_user_roles").upsert({organization_id:organizationId,user_id:target,role,status:"active",granted_by:user.id,granted_at:new Date().toISOString(),revoked_at:null},{onConflict:"organization_id,user_id,role"});
      else await admin.from("organization_user_roles").update({status:"revoked",revoked_at:new Date().toISOString()}).eq("organization_id",organizationId).eq("user_id",target).eq("role",role);
      if(role!=="admin"){
        if(!enabled)await admin.from("team_user_roles").update({status:"revoked",revoked_at:new Date().toISOString()}).eq("user_id",target).eq("role",role).in("team_id",(await admin.from("teams").select("id").eq("organization_id",organizationId)).data?.map((x:any)=>x.id)||[]);
        else for(const teamId of teamIds){const {data:team}=await admin.from("teams").select("id").eq("id",teamId).eq("organization_id",organizationId).maybeSingle();if(team)await admin.from("team_user_roles").upsert({team_id:teamId,user_id:target,role,status:"active",granted_by:user.id,granted_at:new Date().toISOString(),revoked_at:null},{onConflict:"team_id,user_id,role"});}
      }
      if(enabled){
        const {error:activationError}=await admin.from("profiles").update({registration_status:"active"}).eq("id",target);
        if(activationError)throw new Error(activationError.message);
      }
      return NextResponse.json({ok:true});
    }
    if (action === "setStaffRoles") {
      const target=String(body.userId||""), wantsAdmin=Boolean(body.admin), wantsAdvisor=Boolean(body.advisor);
      if(!target||(!wantsAdmin&&!wantsAdvisor))
        return NextResponse.json({error:"Choose Advisor, Admin, or Advisor + Admin."},{status:400});
      // Activate desired roles before revoking others, preserving the person's other
      // relationships and enforcing the last-Organization-Admin safeguard.
      for(const role of ["advisor","admin"] as const){
        if((role==="admin"?wantsAdmin:wantsAdvisor))
          await setScopedRole(admin,{actorId:user.id,targetId:target,organizationId,role,enabled:true});
      }
      for(const role of ["admin","advisor"] as const){
        if(!(role==="admin"?wantsAdmin:wantsAdvisor))
          await setScopedRole(admin,{actorId:user.id,targetId:target,organizationId,role,enabled:false});
      }
      return NextResponse.json({ok:true});
    }
    if (action === "inviteStaff") {
      const email=String(body.email||"").trim().toLowerCase(), role=String(body.role||"advisor");
      if(!email||!["admin","advisor"].includes(role)) return NextResponse.json({error:"A valid staff email and role are required."},{status:400});
      const {data:existingProfile}=await admin.from("profiles").select("id,email").ilike("email",email).maybeSingle();
      if(existingProfile){
        const {data:existingMember}=await admin.from("organization_members").select("id").eq("organization_id",organizationId).eq("user_id",existingProfile.id).maybeSingle();
        if(existingMember) return NextResponse.json({error:"That person already has access to this organization."},{status:400});
      }
      await admin.from("organization_staff_invites").update({status:"cancelled"}).eq("organization_id",organizationId).eq("email",email).eq("status","pending");
      const {data:invite,error}=await admin.from("organization_staff_invites").insert({organization_id:organizationId,email,role,organization_view_access:role==="admin"?true:Boolean(body.organizationViewAccess),invited_by:user.id}).select("id,invite_token").single();
      if(error) throw new Error(error.message);
      const appUrl=(process.env.NEXT_PUBLIC_APP_URL||"https://www.rltnl.com").replace(/\/$/,"");
      const inviteUrl=`${appUrl}/signup?staff_token=${encodeURIComponent(String(invite.invite_token))}`;
      return NextResponse.json({ok:true,inviteUrl});
    }
    if (action === "cancelStaffInvite") {
      const {error}=await admin.from("organization_staff_invites").update({status:"cancelled"}).eq("id",String(body.inviteId||"")).eq("organization_id",organizationId).eq("status","pending");
      if(error) throw new Error(error.message);return NextResponse.json({ok:true});
    }
    if (action === "updateStaff") {
      const target=String(body.userId||""), role=String(body.role||"advisor");
      if(!target||!["admin","advisor"].includes(role)) return NextResponse.json({error:"Staff member and role are required."},{status:400});
      const {data:current}=await admin.from("organization_members").select("role,status").eq("organization_id",organizationId).eq("user_id",target).maybeSingle();
      if(!current) return NextResponse.json({error:"Staff access was not found."},{status:404});
      if(current.role==="admin"&&role!=="admin"){const {count}=await admin.from("organization_members").select("*",{count:"exact",head:true}).eq("organization_id",organizationId).eq("role","admin").eq("status","active");if((count||0)<=1)return NextResponse.json({error:"Add another Admin before changing the organization's last Admin."},{status:400});}
      const {error}=await admin.from("organization_members").update({role,organization_view_access:role==="admin"?true:Boolean(body.organizationViewAccess),organization_view_granted_by:role==="admin"||body.organizationViewAccess?user.id:null,organization_view_granted_at:role==="admin"||body.organizationViewAccess?new Date().toISOString():null}).eq("organization_id",organizationId).eq("user_id",target);
      if(error) throw new Error(error.message);
      await admin.from("user_roles").upsert({user_id:target,role},{onConflict:"user_id,role"});
      return NextResponse.json({ok:true});
    }
    if (action === "removeStaff") {
      const target=String(body.userId||"");const {data:current}=await admin.from("organization_members").select("role").eq("organization_id",organizationId).eq("user_id",target).maybeSingle();
      if(current?.role==="admin"){const {count}=await admin.from("organization_members").select("*",{count:"exact",head:true}).eq("organization_id",organizationId).eq("role","admin").eq("status","active");if((count||0)<=1)return NextResponse.json({error:"You cannot remove the organization's last Admin."},{status:400});}
      const {error}=await admin.from("organization_members").update({status:"revoked",suspended_at:new Date().toISOString(),suspended_by:user.id}).eq("organization_id",organizationId).eq("user_id",target);
      if(error) throw new Error(error.message);return NextResponse.json({ok:true});
    }
    if (action === "setTeamAccess") {
      const target=String(body.userId||""),teamId=String(body.teamId||""),mode=String(body.mode||"remove");
      if(scope?.organization_admin===false&&(!scope.team_ids?.includes(teamId)||(body.scope&&body.scope!=="team")))return NextResponse.json({error:"That team or access scope is outside your Team Admin permissions."},{status:403});
      if(scope?.organization_admin===false){
        const {data:protectedAdmin,error:protectedError}=await admin.from("team_user_roles").select("team_id")
          .eq("team_id",teamId).eq("user_id",target).eq("role","admin").eq("status","active").maybeSingle();
        if(protectedError)throw new Error(protectedError.message);
        if(protectedAdmin)return NextResponse.json({error:"Only an Organization Admin can remove a Team Admin."},{status:403});
      }
      const {data:team}=await admin.from("teams").select("id").eq("id",teamId).eq("organization_id",organizationId).maybeSingle();
      if(!target||!team)return NextResponse.json({error:"Team access was not found."},{status:404});
      const teamIds=((await admin.from("teams").select("id").eq("organization_id",organizationId)).data||[]).map((x:any)=>x.id);
      const targetTeams=body.scope==="organization"?teamIds:body.scope==="allTeams"?teamIds:[teamId];
      if(mode==="suspend"){
        await admin.from("team_user_roles").update({status:"suspended",revoked_at:new Date().toISOString()}).eq("user_id",target).in("team_id",targetTeams);
      }else{
        await admin.from("team_user_roles").update({status:"revoked",revoked_at:new Date().toISOString()}).eq("user_id",target).in("team_id",targetTeams);
        await admin.from("team_members").delete().eq("user_id",target).in("team_id",targetTeams);
      }
      if(body.scope==="organization"){
        const {data:member}=await admin.from("organization_members").select("role").eq("organization_id",organizationId).eq("user_id",target).maybeSingle();
        if(member?.role==="admin"){const {count}=await admin.from("organization_members").select("*",{count:"exact",head:true}).eq("organization_id",organizationId).eq("role","admin").eq("status","active");if((count||0)<=1)return NextResponse.json({error:"You cannot remove or suspend the organization's last Admin."},{status:400});}
        await admin.from("organization_members").update({status:mode==="suspend"?"suspended":"revoked",suspended_at:new Date().toISOString(),suspended_by:user.id}).eq("organization_id",organizationId).eq("user_id",target);
      }
      return NextResponse.json({ok:true});
    }
    if (action === "update") {
      const name = String(body.name || "").trim(),
        branchName = String(body.branchName || "").trim() || null,
        city = String(body.city || "").trim(),
        state = String(body.state || "")
          .trim()
          .toUpperCase(),
        organizationType = ["travel_club","high_school"].includes(String(body.organizationType||"")) ? String(body.organizationType) : null;
      if (!name || !city || !state)
        return NextResponse.json(
          { error: "Organization, city and state are required." },
          { status: 400 },
        );
      const {data:before}=await admin.from("organizations").select("organization_type").eq("id",organizationId).single();
      const { error } = await admin
        .from("organizations")
        .update({ name, branch_name: branchName, city, state, organization_type: organizationType })
        .eq("id", organizationId);
      if (error) throw new Error(error.message);
      if(organizationType && before?.organization_type!==organizationType) await applySmartOrder(admin,organizationId,organizationType);
      return NextResponse.json({ ok: true });
    }
    if (action === "regenerateCode") {
      const joinCode = await uniqueCode(admin);
      const { error } = await admin
        .from("organizations")
        .update({ join_code: joinCode })
        .eq("id", organizationId);
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true, joinCode });
    }
    if (action === "addTeam") {
      const name = String(body.name || "").trim(),
        ageGroupInput = String(body.ageGroup || "").trim(),
        ageGroup = ageGroupInput || (inferredAge(name) ? `${inferredAge(name)}U` : null);
      const {data:existingTeams}=await admin.from("teams").select("id,name,age_group,sort_order").eq("organization_id",organizationId).is("archived_at",null);
      const nextSort=(existingTeams||[]).reduce((m:any,t:any)=>Math.max(m,Number(t.sort_order||0)),0)+10;
      if (!name)
        return NextResponse.json(
          { error: "Team name is required." },
          { status: 400 },
        );
      const { error } = await admin
        .from("teams")
        .insert({ organization_id: organizationId, name, age_group: ageGroup, sort_order: nextSort });
      if (error)
        throw new Error(
          error.code === "23505"
            ? "That team already exists in this organization."
            : error.message,
        );
      const {data:o}=await admin.from("organizations").select("organization_type").eq("id",organizationId).single();
      if(o?.organization_type) await applySmartOrder(admin,organizationId,o.organization_type);
      return NextResponse.json({ ok: true });
    }
    if (action === "renameTeam") {
      const teamId = String(body.teamId || ""),
        name = String(body.name || "").trim(),
        ageGroup = String(body.ageGroup || "").trim() || null;
      if (!teamId || !name)
        return NextResponse.json(
          { error: "Team and name are required." },
          { status: 400 },
        );
      const { error } = await admin
        .from("teams")
        .update({ name, age_group: ageGroup })
        .eq("id", teamId)
        .eq("organization_id", organizationId);
      if (error)
        throw new Error(
          error.code === "23505"
            ? "That team already exists in this organization."
            : error.message,
        );
      return NextResponse.json({ ok: true });
    }
    if (action === "reorderTeams") {
      const teamIds=Array.isArray(body.teamIds)?body.teamIds.map(String):[];
      const {data:owned}=await admin.from("teams").select("id").eq("organization_id",organizationId).in("id",teamIds);
      if(!teamIds.length||(owned||[]).length!==teamIds.length)return NextResponse.json({error:"Team order is invalid."},{status:400});
      for(let i=0;i<teamIds.length;i++){const {error}=await admin.from("teams").update({sort_order:(i+1)*10}).eq("id",teamIds[i]).eq("organization_id",organizationId);if(error)throw new Error(error.message);}
      return NextResponse.json({ok:true});
    }
    if (action === "archiveTeam") {
      const teamId = String(body.teamId || "");
      const { count } = await admin
        .from("team_members")
        .select("*", { count: "exact", head: true })
        .eq("team_id", teamId);
      if (count)
        return NextResponse.json(
          { error: "Move players to another team before archiving this team." },
          { status: 400 },
        );
      const { error } = await admin
        .from("teams")
        .update({ archived_at: new Date().toISOString() })
        .eq("id", teamId)
        .eq("organization_id", organizationId);
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true });
    }
    if (action === "restoreTeam") {
      const teamId = String(body.teamId || "");
      const { error } = await admin
        .from("teams")
        .update({ archived_at: null })
        .eq("id", teamId)
        .eq("organization_id", organizationId);
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json(
      { error: "Unsupported organization action." },
      { status: 400 },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not update organization setup.",
      },
      { status: 500 },
    );
  }
}
