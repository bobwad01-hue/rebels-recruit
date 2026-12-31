import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-server'
import { createAdminClient } from '@/lib/supabase-admin'
import { redeemRecoveryLink } from '@/lib/password-recovery-server'

type ProfileState = {
  app_role: string | null
  profile_completed_at: string | null
}

function profilePath(role:string){return role==='athlete'?'/profile':role==='parent'?'/parent/profile':'/advisors/profile'}
function homePath(role:string,organizationAdmin=false){return role==='athlete'?'/dashboard':role==='parent'?'/parent':role==='admin'&&organizationAdmin?'/organization':'/advisors'}
function clientIp(request:Request){return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||request.headers.get('x-real-ip')||null}

async function recordSignupAcceptance(request:Request,userId:string){
  const admin=createAdminClient()
  const{data:docs,error:docsError}=await admin.from('legal_document_versions').select('id,document_type').eq('is_current',true).in('document_type',['terms_of_service','privacy_policy'])
  if(docsError)return false
  const terms=(docs||[]).find((d:any)=>d.document_type==='terms_of_service'),privacy=(docs||[]).find((d:any)=>d.document_type==='privacy_policy')
  if(!terms||!privacy)return false
  const{data:existing}=await admin.from('user_legal_acceptances').select('id').eq('user_id',userId).eq('terms_version_id',terms.id).eq('privacy_version_id',privacy.id).limit(1).maybeSingle()
  if(existing)return true
  const{error}=await admin.from('user_legal_acceptances').insert({user_id:userId,terms_version_id:terms.id,privacy_version_id:privacy.id,acceptance_context:'signup',acceptance_method:'clickwrap',user_agent:request.headers.get('user-agent'),ip_address:clientIp(request)})
  return !error
}
async function recordAgeAttestation(request:Request,userId:string){const admin=createAdminClient();const{data:existing}=await admin.from('user_age_attestations').select('id').eq('user_id',userId).eq('attestation','age_13_or_older').limit(1).maybeSingle();if(existing)return true;const{error}=await admin.from('user_age_attestations').insert({user_id:userId,attestation:'age_13_or_older',context:'signup',user_agent:request.headers.get('user-agent'),ip_address:clientIp(request)});return !error}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url)
  const code = requestUrl.searchParams.get('code')
  const next = requestUrl.searchParams.get('next')
  // Recovery must never enter signup, legal acceptance, invitation redemption,
  // or normal account navigation. Its separate client has no ordinary app session.
  if (next === '/reset-password') {
    try { return await redeemRecoveryLink(request) }
    catch { return NextResponse.redirect(new URL('/reset-password?error=invalid_link',requestUrl.origin),{headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}}) }
  }
  const signupRole = requestUrl.searchParams.get('signup_role')
  const legalSignup = requestUrl.searchParams.get('legal_signup') === '1'
  const age13Plus = requestUrl.searchParams.get('age_13_plus') === '1'
  const advisorAccountType=requestUrl.searchParams.get('advisor_account_type')
  const joinToken=requestUrl.searchParams.get('join_token')
  const supabase = await createClient()
  const admin = createAdminClient()

  if (code) {
    const {error:exchangeError}=await supabase.auth.exchangeCodeForSession(code)
    if(exchangeError)return NextResponse.redirect(new URL('/login?error=oauth_session',requestUrl.origin))
  }


  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(new URL('/login', requestUrl.origin))
  const passwordAthleteSignup=legalSignup&&user.user_metadata?.app_role==='athlete'&&user.user_metadata?.age_13_plus===true

  if(legalSignup&&signupRole==='athlete'&&!age13Plus){
    await supabase.auth.signOut()
    return NextResponse.redirect(new URL('/signup?error=age_requirement',requestUrl.origin))
  }
  if(legalSignup&&(age13Plus||passwordAthleteSignup)){
    const ageRecorded=await recordAgeAttestation(request,user.id)
    if(!ageRecorded)return NextResponse.redirect(new URL('/signup?error=age_recording',requestUrl.origin))
  }

  const { data, error: profileError } = await admin
    .from('profiles')
    .select('app_role,profile_completed_at,registration_status')
    .eq('id', user.id)
    .single()
  if (profileError || !data) return NextResponse.redirect(new URL('/service-unavailable', requestUrl.origin))

  // New accounts may not use RLTNL until a live invitation is redeemed.
  // Check invitation on the server, not merely the signup page or OAuth URL.
  if (data?.registration_status === 'pending_invite') {
    let validJoin = false
    if (joinToken && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(joinToken)) {
      const { data: link } = await admin.from('organization_join_links')
        .select('role,team_id,active,preauthorized,expires_at,redeemed_at,team:teams(id,archived_at)')
        .eq('token',joinToken).eq('active',true).maybeSingle()
      const requestedRole = signupRole || user.user_metadata?.app_role || data.app_role || 'athlete'
      validJoin = Boolean(link && (!link.preauthorized || (!link.redeemed_at && (!link.expires_at || Date.parse(link.expires_at)>Date.now()))) && (!link.team_id || ((link.team as any)?.id && !(link.team as any)?.archived_at)) && (
        (link.role === 'family' && link.team_id && ['athlete','parent'].includes(requestedRole)) ||
        (['athlete','parent'].includes(link.role) && link.role === requestedRole) ||
        (['advisor','admin','advisor_admin','advisor_team_admin','advisor_admin_team_admin'].includes(link.role) && requestedRole === 'advisor')
      ))
    }
    const { data: staffInvite } = user.email ? await admin.from('organization_staff_invites')
      .select('id').ilike('email',user.email.trim()).eq('status','pending').limit(1).maybeSingle() : {data:null}
    if (!validJoin && !staffInvite) return NextResponse.redirect(new URL('/invitation-required',requestUrl.origin))
  }

  let profile: ProfileState | null = data
    ? { app_role: data.app_role ?? null, profile_completed_at: data.profile_completed_at ?? null }
    : null

  if (data.registration_status==='pending_invite' && !profile?.profile_completed_at && (signupRole === 'athlete' || signupRole === 'advisor' || signupRole === 'parent') && profile?.app_role !== signupRole) {
    await admin.from('profiles').update({ app_role: signupRole }).eq('id', user.id)
    profile = { app_role: signupRole, profile_completed_at: profile?.profile_completed_at ?? null }
  }

  if(data.registration_status==='pending_invite'&&(signupRole==='advisor'||user.user_metadata?.app_role==='advisor')&&!profile?.profile_completed_at){
    const accountType=advisorAccountType||user.user_metadata?.advisor_account_type||'independent'
    await admin.from('profiles').update({advisor_account_type:accountType,commercial_status:accountType==='independent'?'pending':'not_required'}).eq('id',user.id)
  }

  const {data:accepted,error:acceptError}=await supabase.rpc('has_current_legal_acceptance')
  if(acceptError)return NextResponse.redirect(new URL('/service-unavailable',requestUrl.origin))
  if(!accepted){
    if(legalSignup){
      const recorded=await recordSignupAcceptance(request,user.id)
      if(!recorded){const u=new URL('/legal/accept',requestUrl.origin);u.searchParams.set('context','signup');if(joinToken)u.searchParams.set('join_token',joinToken);return NextResponse.redirect(u)}
    }else{const u=new URL('/legal/accept',requestUrl.origin);u.searchParams.set('context','existing_account');if(joinToken)u.searchParams.set('join_token',joinToken);return NextResponse.redirect(u)}
  }

  // Materialize any verified organization staff invitation for this email.
  // Access is granted only after Supabase has authenticated the exact invited email.
  if(user.email && user.email_confirmed_at){
    const email=user.email.trim().toLowerCase();
    const{data:invites}=await admin.from('organization_staff_invites').select('id,email,organization_id,role,organization_view_access').ilike('email',email).eq('status','pending');
    for(const invite of invites||[]){
      if(invite.email?.trim().toLowerCase()!==email)continue;
      const role=invite.role==='admin'?'admin':'advisor';
      const{data:existingMember,error:existingMemberError}=await admin.from('organization_members').select('status')
        .eq('organization_id',invite.organization_id).eq('user_id',user.id).maybeSingle();
      if(existingMemberError || (existingMember && existingMember.status!=='active')) continue;
      const memberValues={
        organization_id:invite.organization_id,user_id:user.id,role,status:'active',joined_at:new Date().toISOString(),
        organization_view_access:role==='admin'?true:Boolean(invite.organization_view_access),
        organization_view_granted_by:role==='admin'||invite.organization_view_access?user.id:null,
        organization_view_granted_at:role==='admin'||invite.organization_view_access?new Date().toISOString():null
      };
      // Guard the update against concurrent revocation; insert only when no row exists.
      // Explicit reusable invitation acceptance remains in the separate join endpoint.
      const membership=existingMember
        ? await admin.from('organization_members').update(memberValues).eq('organization_id',invite.organization_id).eq('user_id',user.id).eq('status','active').select('id').maybeSingle()
        : await admin.from('organization_members').insert(memberValues).select('id').maybeSingle();
      if(!membership.error && membership.data){
        const {error:roleError}=await admin.from('user_roles').upsert({user_id:user.id,role},{onConflict:'user_id,role'});
        if(roleError)continue;
        const {error:profileError}=await admin.from('profiles').update({
          app_role:'advisor',advisor_account_type:'organization',commercial_status:'not_required',
          registration_status:'active'
        }).eq('id',user.id);
        if(profileError)continue;
        await admin.from('organization_staff_invites').update({status:'accepted'}).eq('id',invite.id);
        if(!profile?.profile_completed_at){
          profile={app_role:'advisor',profile_completed_at:profile?.profile_completed_at??null};
        }
      }
    }
  }

  // Preserve relationship-based team/org access through first-time signup.
  // The join endpoint is additive: it adds organization/team roles without replacing existing access.
  if(joinToken){
    const joinUrl=new URL('/join/'+encodeURIComponent(joinToken),requestUrl.origin)
    return NextResponse.redirect(joinUrl)
  }

  const {data:platformRole,error:platformRoleError}=await supabase.from('platform_roles').select('role').eq('user_id',user.id).eq('role','super_owner').maybeSingle()
  if(platformRoleError)return NextResponse.redirect(new URL('/service-unavailable',requestUrl.origin))
  if(platformRole?.role==='super_owner'&&profile?.profile_completed_at)return NextResponse.redirect(new URL('/platform-admin',requestUrl.origin))

  const cookieView=request.headers.get('cookie')?.match(/(?:^|;\s*)rr-active-view=([^;]+)/)?.[1];
  const savedView=cookieView||null;
  const {data:roleRows,error:roleRowsError}=await supabase.from('user_roles').select('role').eq('user_id',user.id);
  if(roleRowsError)return NextResponse.redirect(new URL('/service-unavailable',requestUrl.origin));
  const available=new Set((roleRows||[]).map((x:any)=>String(x.role)));
  if(available.has('athlete')&&profile?.app_role!=='athlete'){
    const {data:athlete,error}=await supabase.from('athlete_profiles').select('user_id').eq('user_id',user.id).maybeSingle();
    if(error)return NextResponse.redirect(new URL('/service-unavailable',requestUrl.origin));
    if(!athlete)available.delete('athlete');
  }
  const primary=profile?.app_role||'athlete';
  const role=savedView&&available.has(savedView)?savedView:available.has(primary)?primary:['admin','advisor','parent','athlete'].find(r=>available.has(r))||primary;
  let organizationAdmin=false;
  if(role==='admin'){
    const {data:members,error}=await supabase.from('organization_members').select('organization_id').eq('user_id',user.id).eq('role','admin').eq('status','active').limit(1);
    if(error)return NextResponse.redirect(new URL('/service-unavailable',requestUrl.origin));
    organizationAdmin=!!members?.length;
  }
  const destination=!profile?.profile_completed_at?profilePath(primary):homePath(role,organizationAdmin);
  const response=NextResponse.redirect(new URL(destination,requestUrl.origin));
  response.cookies.set('rr-active-view',role,{path:'/',sameSite:'lax',maxAge:31536000,secure:requestUrl.protocol==='https:'});
  return response
}

