import {createAdminClient} from '@/lib/supabase-admin';
import {decryptGoogleToken} from '@/lib/google-token-crypto';
import {GMAIL_INBOX_MONITORING_ENABLED,isSendOnlyGmailScope} from '@/lib/gmail-feature-mode';

type Service='gmail'|'calendar';
type GoogleTokenResponse={access_token?:string;expires_in?:number;scope?:string;token_type?:string;error?:string;error_description?:string};

export async function getGoogleAccessToken(userId:string,service:Service){
  const clientId=process.env.GOOGLE_WORKSPACE_CLIENT_ID||process.env.GOOGLE_CLIENT_ID;
  const clientSecret=process.env.GOOGLE_WORKSPACE_CLIENT_SECRET||process.env.GOOGLE_CLIENT_SECRET;
  if(!clientId||!clientSecret)throw new Error('Google Workspace OAuth is not configured.');

  const admin=createAdminClient();
  const {data,error}=await admin.from('google_workspace_tokens')
    .select('refresh_token_ciphertext,refresh_token_iv,refresh_token_tag,scope')
    .eq('user_id',userId)
    .eq('service',service)
    .maybeSingle();
  if(error)throw new Error('Could not load the Google connection.');
  if(!data)throw new Error(`${service==='gmail'?'Gmail':'Google Calendar'} is not connected.`);

  if(service==='gmail'&&!GMAIL_INBOX_MONITORING_ENABLED&&!isSendOnlyGmailScope(data.scope))throw new Error('Disconnect and revoke your previous Gmail authorization, then reconnect for sending only.');

  const refreshToken=decryptGoogleToken(data.refresh_token_ciphertext,data.refresh_token_iv,data.refresh_token_tag);
  const tokenRes=await fetch('https://oauth2.googleapis.com/token',{
    method:'POST',
    headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({
      client_id:clientId,
      client_secret:clientSecret,
      refresh_token:refreshToken,
      grant_type:'refresh_token'
    }),
    cache:'no-store'
  });
  const tokens=await tokenRes.json() as GoogleTokenResponse;
  if(!tokenRes.ok||!tokens.access_token){
    // Only a confirmed invalid grant warrants reconnecting; transient failures do not.
    if(service==='gmail'&&tokens.error==='invalid_grant'){
      try{const key='gmail-reconnect:'+new Date().toISOString().slice(0,10);
      const result=await admin.from('notifications').insert({user_id:userId,title:'Google connection needs attention',body:'Reconnect Gmail before sending recruiting email.',kind:'google_connection',url:'/compose-email?tab=google',dedupe_key:key});
      if(result.error&&result.error.code!=='23505')console.error('Could not record Google connection alert',result.error.code);
      }catch{ /* Preserve original OAuth failure. */ }
    }
    throw new Error(tokens.error_description||'Google authorization needs to be refreshed.');
  }
  const grantedScopes=tokens.scope||data.scope||'';
  if(service==='gmail'&&!GMAIL_INBOX_MONITORING_ENABLED&&!isSendOnlyGmailScope(grantedScopes))throw new Error('Google returned permissions beyond sending. Disconnect and revoke Gmail, then reconnect.');
  return {accessToken:tokens.access_token,grantedScopes};
}
