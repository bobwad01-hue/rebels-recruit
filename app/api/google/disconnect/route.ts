import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase-server';
import {createAdminClient} from '@/lib/supabase-admin';
import {decryptGoogleToken} from '@/lib/google-token-crypto';
import {revokeGoogleRefreshToken} from '@/lib/google-token-revoke';

type Service='gmail'|'calendar';

export async function POST(req:NextRequest){
  const c=await createClient();
  const {data:{user}}=await c.auth.getUser();
  if(!user)return NextResponse.json({error:'Please sign in again.'},{status:401});

  let payload:{service?:string};
  try{payload=await req.json()}catch{return NextResponse.json({error:'Invalid request.'},{status:400})}
  if(payload.service!=='gmail'&&payload.service!=='calendar')return NextResponse.json({error:'Invalid Google service.'},{status:400});
  const service:Service=payload.service;

  try{
    const admin=createAdminClient();
    const {data:token,error:readError}=await admin.from('google_workspace_tokens')
      .select('refresh_token_ciphertext,refresh_token_iv,refresh_token_tag').eq('user_id',user.id).eq('service',service).maybeSingle();
    if(readError)return NextResponse.json({error:'Could not verify your saved Google authorization.'},{status:500});
    if(token){
      const refreshToken=decryptGoogleToken(token.refresh_token_ciphertext,token.refresh_token_iv,token.refresh_token_tag);
      if(!await revokeGoogleRefreshToken(refreshToken))return NextResponse.json({error:'Google could not confirm revocation. Try again or remove RLTNL access in your Google Account connections and contact support if needed.'},{status:502});
    }
    const {error:deleteError}=await admin.from('google_workspace_tokens')
      .delete()
      .eq('user_id',user.id)
      .eq('service',service);
    if(deleteError)return NextResponse.json({error:'Could not remove the saved Google authorization.'},{status:500});

    const statusUpdate=service==='gmail'
      ?{gmail_connected:false,gmail_scope:null,google_email:null,gmail_history_id:null,gmail_watch_expiration:null,updated_at:new Date().toISOString()}
      :{calendar_connected:false,calendar_scope:null,updated_at:new Date().toISOString()};
    const {error:statusError}=await c.from('google_workspace_connections').update(statusUpdate).eq('user_id',user.id);
    if(statusError)return NextResponse.json({error:'The saved Google token was removed, but connection status could not be updated.'},{status:500});

    return NextResponse.json({ok:true,service});
  }catch(error){
    return NextResponse.json({error:'Could not disconnect Google. Please try again or contact support.'},{status:500});
  }
}
