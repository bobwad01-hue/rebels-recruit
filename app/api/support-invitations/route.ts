import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase-server';
import {createAdminClient} from '@/lib/supabase-admin';
export const dynamic='force-dynamic';
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const response=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
const fail=(error:string,status=400)=>response({error},status);
const fields='id,athlete_user_id,email,relationship_type,message,status,created_at,expires_at,last_sent_at,responded_at';
async function session(){
 const c=await createClient(),{data:{user},error}=await c.auth.getUser();
 if(error||!user||!user.email||!user.email_confirmed_at)return null;
 const admin=createAdminClient(),{data:profile,error:profileError}=await admin.from('profiles').select('app_role,account_status,registration_status').eq('id',user.id).maybeSingle();
 if(profileError||!profile||profile.account_status!=='active'||profile.registration_status!=='active')return null;
 return {user,admin,profile,email:user.email.trim().toLowerCase()};
}
export async function GET(){
 try{
  const ctx=await session();if(!ctx)return fail('Sign in with your verified RLTNL account.',401);
  const {admin,user,profile,email}=ctx;
  const [incoming,outgoing]=await Promise.all([
   admin.from('support_invitations').select(fields).eq('email',email).neq('athlete_user_id',user.id).eq('status','pending').gt('expires_at',new Date().toISOString()).order('created_at',{ascending:false}),
   profile.app_role==='athlete'?admin.from('support_invitations').select(fields).eq('athlete_user_id',user.id).order('created_at',{ascending:false}):Promise.resolve({data:[],error:null})
  ]);
  if(incoming.error||outgoing.error)return fail('Invitations are temporarily unavailable.',503);
  const ids=[...new Set((incoming.data||[]).map(r=>r.athlete_user_id))];
  const people=ids.length?await admin.from('profiles').select('id,full_name,account_status,registration_status').in('id',ids):{data:[],error:null};
  if(people.error)return fail('Invitations are temporarily unavailable.',503);
  const names=new Map((people.data||[]).filter(p=>p.account_status==='active'&&p.registration_status==='active').map(p=>[p.id,p.full_name]));
  return response({incoming:(incoming.data||[]).filter(r=>names.has(r.athlete_user_id)).map(r=>({...r,athlete_name:names.get(r.athlete_user_id)||'Athlete'})),outgoing:outgoing.data||[]});
 }catch{return fail('Invitations are temporarily unavailable.',503)}
}
export async function POST(req:NextRequest){
 try{
  const ctx=await session();if(!ctx)return fail('Sign in with your verified RLTNL account.',401);
  const {admin,user,profile,email}=ctx;
  const body=await req.json(),action=String(body.action||''),id=String(body.id||''),now=new Date().toISOString();
  if(action==='accept'||action==='decline'){
   if(!uuid.test(id))return fail('Invalid invitation.');
   const {data,error}=await admin.rpc('respond_support_invitation',{invite_id:id,actor:user.id,decision:action==='accept'?'accepted':'declined'});
   if(error)return fail('Could not respond. Check your verified email and matching account role. If a connection already exists, ask the athlete to review it.',409);
   return response({status:data});
  }
  if(profile.app_role!=='athlete')return fail('Athlete access required.',403);
  if(action==='create'){
   const target=String(body.email||'').trim().toLowerCase(),relationship=String(body.relationship_type||''),message=String(body.message||'').trim();
   if(!emailPattern.test(target)||target.length>254||target===email||!['parent','guardian','advisor'].includes(relationship)||message.length>1000)return fail('Enter a different valid email, relationship and message.');
   // Limit unsolicited requests. This intentionally does not reveal whether an email has an account.
   const since=new Date(Date.now()-86400000).toISOString();
   const count=await admin.from('support_invitations').select('id',{head:true,count:'exact'}).eq('athlete_user_id',user.id).gte('created_at',since);
   if(count.error||count.count===null)return fail('Could not verify invitation limits.',503);
   if(count.count>=10)return fail('Daily invitation limit reached.',429);
   const expired=await admin.from('support_invitations').update({status:'expired'}).eq('athlete_user_id',user.id).eq('email',target).eq('relationship_type',relationship).eq('status','pending').lte('expires_at',now);
   if(expired.error)return fail('Could not prepare the invitation.',503);
   const result=await admin.from('support_invitations').insert({athlete_user_id:user.id,email:target,relationship_type:relationship,message}).select(fields).single();
   if(result.error||!result.data)return fail('Could not create invitation. Check for an existing pending invitation.',409);
   const notify=await admin.rpc('notify_support_invitation',{invite_id:result.data.id});
   return response({invitation:result.data,notificationQueued:!notify.error});
  }
  if(!uuid.test(id))return fail('Invalid invitation.');
  if(action==='cancel'||action==='resend'){
   const update=action==='cancel'?{status:'cancelled',responded_at:now}:{last_sent_at:now};
   let q=admin.from('support_invitations').update(update).eq('id',id).eq('athlete_user_id',user.id).eq('status','pending').gt('expires_at',now);
   if(action==='resend')q=q.lt('last_sent_at',new Date(Date.now()-3600000).toISOString());
   const result=await q.select(fields).maybeSingle();
   if(result.error||!result.data)return fail('Invitation unavailable or recently resent. Try again in an hour.',409);
   const notify=action==='resend'?await admin.rpc('notify_support_invitation',{invite_id:id}):null;
   return response({invitation:result.data,notificationQueued:!notify?.error});
  }
  return fail('Unknown invitation action.');
 }catch{return fail('Could not process the invitation.',503)}
}
