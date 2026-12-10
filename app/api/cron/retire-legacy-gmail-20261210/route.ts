import {NextRequest,NextResponse} from 'next/server';
import {createAdminClient} from '@/lib/supabase-admin';
import {decryptGoogleToken} from '@/lib/google-token-crypto';
import {revokeGoogleRefreshToken} from '@/lib/google-token-revoke';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;

// One-time owner-authorized maintenance: only the two previously audited
// legacy Gmail records. A fresh authorization must never be revoked here.
const TARGETS=[
 {id:'2f77ef80-1f92-43b9-b66e-678248577b53',updatedAt:'2026-10-04T21:13:53.162Z'},
 {id:'bbcd4e45-5b62-4bce-8acd-6c948ddf2a39',updatedAt:'2026-10-04T21:17:07.367Z'}
] as const;
const LEGACY='https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send';
const EXPIRES=Date.parse('2026-12-10T16:00:00Z');

export async function GET(req:NextRequest){
 const secret=process.env.CRON_SECRET;
 if(!secret||req.headers.get('authorization')!==`Bearer ${secret}`)return NextResponse.json({error:'Unauthorized'},{status:401});
 if(process.env.VERCEL_ENV!=='production'||Date.now()>=EXPIRES)return NextResponse.json({ok:true,skipped:'outside maintenance window'});
 let revoked=0,alreadyAbsent=0,changed=0,failed=0;
 const admin=createAdminClient();
 for(const target of TARGETS){
  try{
   const {data:row,error}=await admin.from('google_workspace_tokens').select('scope,updated_at,refresh_token_ciphertext,refresh_token_iv,refresh_token_tag').eq('user_id',target.id).eq('service','gmail').maybeSingle();
   if(error){failed++;continue}
   if(row&&(row.scope!==LEGACY||Date.parse(row.updated_at)!==Date.parse(target.updatedAt))){changed++;continue}
   if(row){
    const refresh=decryptGoogleToken(row.refresh_token_ciphertext,row.refresh_token_iv,row.refresh_token_tag);
    if(!await revokeGoogleRefreshToken(refresh)){failed++;continue}
    // Do not delete a changed or newly connected credential.
    const deletion=await admin.from('google_workspace_tokens').delete().eq('user_id',target.id).eq('service','gmail').eq('scope',LEGACY).eq('updated_at',target.updatedAt).select('user_id');
    if(deletion.error){failed++;continue}
    if(!deletion.data?.length){changed++;continue}
    revoked++;
   }else alreadyAbsent++;
   // A new send-only authorization wins if it was saved during maintenance.
   // Do not touch Calendar flags or any recruiting records.
   const result=await admin.from('google_workspace_connections').update({
    gmail_connected:false,gmail_scope:null,google_email:null,gmail_history_id:null,
    gmail_watch_expiration:null,gmail_last_synced_at:null,updated_at:new Date().toISOString()
   }).eq('user_id',target.id).eq('gmail_scope',LEGACY);
   if(result.error)failed++;
  }catch{failed++}
 }
 const summary={ok:failed===0,revoked,alreadyAbsent,changed,failed};
 // No credentials, identifiers or raw Google responses in logs.
 if(revoked||failed)console.info('Targeted legacy Gmail cleanup',JSON.stringify(summary));
 return NextResponse.json(summary,{status:failed?502:200});
}
