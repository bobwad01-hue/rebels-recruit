import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase-server';
import {getGoogleAccessToken} from '@/lib/google-workspace';

export async function POST(){
 const client=await createClient();
 const {data:{user},error}=await client.auth.getUser();
 if(error||!user)return NextResponse.json({error:'Sign in again to check Gmail.'},{status:401});
 try{
  const {grantedScopes}=await getGoogleAccessToken(user.id,'gmail');
  if(!grantedScopes.split(/\s+/).includes('https://www.googleapis.com/auth/gmail.send'))return NextResponse.json({error:'Sending permission is missing. Reconnect Gmail.'},{status:409});
  return NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
 }catch{
  return NextResponse.json({error:'Google authorization could not be verified. Try again or reconnect Gmail.'},{status:409,headers:{'Cache-Control':'no-store'}});
 }
}
