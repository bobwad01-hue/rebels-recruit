import {PLATFORM_ORGANIZATION_MANAGE_PATH,isLegacyPlatformOrganizationLink} from '@/lib/platform-organization-navigation';
import {createServerClient} from '@supabase/ssr';import {NextResponse,type NextRequest} from 'next/server';
export async function middleware(request:NextRequest){let response=NextResponse.next({request});const supabase=createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{cookies:{getAll:()=>request.cookies.getAll(),setAll:(cs)=>{cs.forEach(({name,value})=>request.cookies.set(name,value));response=NextResponse.next({request});cs.forEach(({name,value,options})=>response.cookies.set(name,value,options))}}});const pathname=request.nextUrl.pathname;// Password recovery uses a separate, server-verified auth cookie namespace.
if(pathname==='/forgot-password'||pathname==='/reset-password'||pathname==='/auth/recovery'||(pathname==='/auth/callback'&&request.nextUrl.searchParams.get('next')==='/reset-password')){
  response.headers.set('Cache-Control','private, no-store');response.headers.set('Referrer-Policy','no-referrer');return response;
}
if(/\.[a-zA-Z0-9]+$/.test(pathname)&&!pathname.startsWith('/api/'))return response;if(pathname==='/api/google/gmail/push'||pathname==='/api/google/gmail/sync'||pathname==='/api/cron/college-softball-staff'||pathname==='/api/platform/college-staff-intelligence/division-import'&&request.method==='GET'||pathname==='/api/cron/gmail-watch'||pathname==='/api/cron/calendar-subscriptions')return response;if(pathname==='/intelligence'||pathname.startsWith('/intelligence/')){const url=request.nextUrl.clone();url.pathname=pathname.replace(/^\/intelligence/,'/insights');return NextResponse.redirect(url,308)}const {data:{user}}=await supabase.auth.getUser();
const {data:sessionProfileRaw,error:accessError}=user
  ?await supabase.rpc('current_account_access').maybeSingle()
  :{data:null,error:null};
const sessionProfile=sessionProfileRaw as {app_role?:string;account_status?:string;registration_status?:string}|null;
// A failed status lookup is NOT an uninvited account. Fail closed without
// changing the user's role, legal acceptance, or invitation state.
if(user&&(accessError||!sessionProfile)){
  if(pathname==='/service-unavailable')return response;
  if(pathname.startsWith('/api/'))return NextResponse.json(
    {error:'We could not verify account access right now. Please try again.'},
    {status:503,headers:{'Cache-Control':'no-store','Retry-After':'10'}},
  );
  return NextResponse.redirect(new URL('/service-unavailable',request.url));
}
if(user&&sessionProfile?.account_status==='suspended'){
  if(pathname==='/account-suspended')return response;
  if(pathname.startsWith('/api/'))return NextResponse.json(
    {error:'This account is suspended. Contact RLTNL support.'},
    {status:403,headers:{'Cache-Control':'no-store'}},
  );
  return NextResponse.redirect(new URL('/account-suspended',request.url));
}
if(user&&(pathname==='/service-unavailable'||(sessionProfile?.registration_status==='active'&&pathname==='/invitation-required'))){
  return NextResponse.redirect(new URL('/auth/callback',request.url));
}
// Invite-only registration: no pending account may access app pages or
// service-role APIs before a real team or staff relationship is established.
// Auth callback, legal acceptance, and the join endpoint remain accessible.
if(user&&sessionProfile?.registration_status!=='active'){
  const pendingApiAllowed=pathname==='/api/demo-request'||pathname==='/api/join'||pathname==='/api/legal/accept'
    ||pathname==='/api/staff-invite'||(pathname==='/api/signup/status'&&request.method==='GET');
  if(pathname.startsWith('/api/')&&!pendingApiAllowed){
    return NextResponse.json(
      {error:'A valid organization or team invitation is required before this account can use RLTNL Recruiting.'},
      {status:403,headers:{'Cache-Control':'no-store'}},
    );
  }
  const pendingPageAllowed=pathname==='/'||pathname==='/demo'||pathname==='/request-access'||pathname==='/privacy'||pathname==='/terms'
    ||pathname==='/invitation-required'||pathname==='/account-suspended'
    ||pathname==='/legal/accept'||pathname==='/reset-password'
    ||pathname.startsWith('/auth/')||/^\/join\/[^/]+\/?$/.test(pathname);
  if(pendingPageAllowed||pendingApiAllowed)return response;
  if(pathname==='/login'||pathname==='/signup'){
    const token=request.nextUrl.searchParams.get('join_token');
    if(token)return NextResponse.redirect(new URL('/join/'+encodeURIComponent(token),request.url));
  }
  return NextResponse.redirect(new URL('/invitation-required',request.url));
}
const publicPaths=['/','/demo','/request-access','/privacy','/terms','/account-suspended','/invitation-required'];const isPublicPath=publicPaths.includes(pathname)||pathname.startsWith('/login')||pathname.startsWith('/signup')||pathname.startsWith('/auth')||pathname.startsWith('/forgot-password')||pathname.startsWith('/reset-password');const isJoinLink=/^\/join\/[^/]+\/?$/.test(pathname);const publicInviteLookup=(request.method==='GET'&&(pathname==='/api/join'||pathname==='/api/staff-invite'))||(request.method==='POST'&&(pathname==='/api/signup/authorize'||pathname==='/api/demo-request'));if(!user&&isJoinLink){const url=new URL('/signup',request.url);url.searchParams.set('join_token',decodeURIComponent(pathname.split('/')[2]));return NextResponse.redirect(url)}if(!user&&!isPublicPath&&!publicInviteLookup)return NextResponse.redirect(new URL('/login',request.url));if(user&&(pathname==='/login'||pathname==='/signup')){const token=request.nextUrl.searchParams.get('join_token');if(token)return NextResponse.redirect(new URL('/join/'+encodeURIComponent(token),request.url));return NextResponse.redirect(new URL('/auth/callback',request.url))}if(user){let role=sessionProfile?.app_role||'athlete';
// This is a distinct platform workspace. A personal active-view cookie is
// not a platform permission check. Account status and invitation gates above
// still apply, and the platform role must be verified on the server.
if(pathname===PLATFORM_ORGANIZATION_MANAGE_PATH){
 const {data:platform,error:platformError}=await supabase.from('platform_roles').select('role').eq('user_id',user.id).eq('role','super_owner').maybeSingle();
 if(platformError)return NextResponse.redirect(new URL('/service-unavailable',request.url));
 if(!platform)return NextResponse.redirect(new URL('/auth/callback',request.url));
 return response;
}
const preferred=request.cookies.get('rr-active-view')?.value;
if(!pathname.startsWith('/api/')&&preferred&&preferred!==role&&['athlete','parent','advisor','admin'].includes(preferred)){
 const {data:granted,error:grantError}=await supabase.from('user_roles').select('role').eq('user_id',user.id).eq('role',preferred).maybeSingle();
 if(grantError)return NextResponse.redirect(new URL('/service-unavailable',request.url));
 if(granted){if(preferred==='athlete'){const{data:athlete,error}=await supabase.from('athlete_profiles').select('user_id').eq('user_id',user.id).maybeSingle();if(error)return NextResponse.redirect(new URL('/service-unavailable',request.url));if(athlete)role=preferred}else role=preferred}
}
// Previously issued deep links should also work for a Super Owner whose
// saved personal view is Parent or Athlete. Do not change their cookie.
if(isLegacyPlatformOrganizationLink(pathname,request.nextUrl.searchParams,role)){
 const {data:platform,error:platformError}=await supabase.from('platform_roles').select('role').eq('user_id',user.id).eq('role','super_owner').maybeSingle();
 if(platformError)return NextResponse.redirect(new URL('/service-unavailable',request.url));
 if(platform){const url=request.nextUrl.clone();url.pathname=PLATFORM_ORGANIZATION_MANAGE_PATH;return NextResponse.redirect(url)}
}
const previewRole=request.nextUrl.searchParams.get('previewRole');if(pathname==='/videos')return NextResponse.redirect(new URL(role==='athlete'?'/dashboard':role==='parent'?'/parent':'/advisors',request.url));if(['athlete','parent','advisor','admin'].includes(String(previewRole))){const{data:platform}=await supabase.from('platform_roles').select('role').eq('user_id',user.id).eq('role','super_owner').maybeSingle();if(platform)return response}const isStaff=role==='advisor'||role==='admin'||role==='owner';const staffOnly=['/advisors','/organization','/exports'];const athleteOnly=['/dashboard','/profile','/colleges','/connections','/discover','/activity','/reminders','/social','/tasks','/manage-access','/family-access','/advisor-requests','/game-plan'];const parentOnly=['/parent'];const sharedAuthenticated=['/messages','/settings'];const parentForbidden=['/dashboard','/profile','/connections','/discover','/activity','/reminders','/social','/tasks','/manage-access','/family-access','/advisor-requests','/game-plan','/fit-profile','/compare','/events','/insights'];if(sharedAuthenticated.some(x=>pathname===x||pathname.startsWith(x+'/')))return response;if(role==='athlete'&&staffOnly.some(x=>pathname===x||pathname.startsWith(x+'/')))return NextResponse.redirect(new URL('/dashboard',request.url));if(role==='athlete'&&parentOnly.some(x=>pathname===x||pathname.startsWith(x+'/')))return NextResponse.redirect(new URL('/dashboard',request.url));if(role==='parent'&&staffOnly.some(x=>pathname===x||pathname.startsWith(x+'/')))return NextResponse.redirect(new URL('/parent',request.url));if(role==='parent'&&parentForbidden.some(x=>pathname===x||pathname.startsWith(x+'/')))return NextResponse.redirect(new URL('/parent',request.url));if(role==='parent'&&(pathname.startsWith('/colleges/')||pathname.startsWith('/coaches/'))&&!request.nextUrl.searchParams.get('athlete'))return NextResponse.redirect(new URL('/parent',request.url));const staffRelationshipRoute=(pathname.startsWith('/colleges/')||pathname.startsWith('/coaches/'))&&(request.nextUrl.searchParams.get('staff')==='1'||!!request.nextUrl.searchParams.get('athlete'));if(isStaff&&athleteOnly.some(x=>pathname===x||pathname.startsWith(x+'/'))&&!staffRelationshipRoute)return NextResponse.redirect(new URL('/advisors',request.url));if(isStaff&&parentOnly.some(x=>pathname===x||pathname.startsWith(x+'/')))return NextResponse.redirect(new URL('/advisors',request.url))}return response}
export const config={matcher:['/((?!api/google/gmail/(?:push|sync)|_next/static|_next/image|favicon.ico).*)']};

