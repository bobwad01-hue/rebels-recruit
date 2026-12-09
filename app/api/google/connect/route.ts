import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase-server';
import {safeGoogleReturnTo} from '@/lib/google-oauth-return';
import {createAdminClient} from '@/lib/supabase-admin';
import {GMAIL_INBOX_MONITORING_ENABLED,isSendOnlyGmailScope} from '@/lib/gmail-feature-mode';

const SCOPES={
  gmail:['https://www.googleapis.com/auth/gmail.send']
};
const STATE_COOKIE='rr_google_oauth_state';

export async function GET(req:NextRequest){
  const c=await createClient();
  const {data:{user}}=await c.auth.getUser();
  if(!user)return NextResponse.redirect(new URL('/login',req.url));

  const safeReturnTo=safeGoogleReturnTo(req.nextUrl.searchParams.get('return_to'));
  const failure=(code:string)=>{const target=new URL(safeReturnTo||'/settings',req.nextUrl.origin);target.searchParams.set('google',code);return NextResponse.redirect(target)};
  const service=req.nextUrl.searchParams.get('service') as keyof typeof SCOPES;
  if(!service||!SCOPES[service])return failure('invalid');

  // Retire the older grant before replacing its saved refresh token.
  if(service==='gmail'&&!GMAIL_INBOX_MONITORING_ENABLED){
    try{
      const {data,error}=await createAdminClient().from('google_workspace_tokens').select('scope').eq('user_id',user.id).eq('service','gmail').maybeSingle();
      if(error)return failure('connection-failed');
      if(data&&!isSendOnlyGmailScope(data.scope))return failure('legacy-grant');
    }catch{return failure('connection-failed')}
  }

  const clientId=process.env.GOOGLE_WORKSPACE_CLIENT_ID||process.env.GOOGLE_CLIENT_ID;
  if(!clientId)return failure('not-configured');

  const state=crypto.randomUUID();
  const statePayload=Buffer.from(JSON.stringify({state,service,userId:user.id,returnTo:safeReturnTo})).toString('base64url');
  const appOrigin=(process.env.NEXT_PUBLIC_APP_URL||req.nextUrl.origin).replace(/\/$/,'');
  const callback=new URL('/api/google/callback',appOrigin).toString();
  const p=new URLSearchParams({
    client_id:clientId,
    redirect_uri:callback,
    response_type:'code',
    access_type:'offline',
    prompt:'select_account consent',
    include_granted_scopes:'false',
    scope:SCOPES[service].join(' '),
    state
  });

  const res=NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${p}`);
  res.cookies.set(STATE_COOKIE,statePayload,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:600});
  return res;
}
