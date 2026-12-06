import type {createClient} from '@/lib/supabase-browser';
import {possibleDuplicateEmail} from '@/lib/interaction-workspace';
type Client=ReturnType<typeof createClient>;
type Payload={athlete_user_id:string;actor_user_id:string;college_id:string;coach_id:string|null;type:string;initiated_by:string;date:string|null;date_precision:string;date_year:number|null;date_month:number|null;note:string};
export async function saveManualInteraction(c:Client,payload:Payload,dueDate:string|null,confirmDuplicate:()=>boolean){
 if(!payload.college_id)throw Error('Choose a school.');
 if(payload.coach_id){const check=await c.from('college_coaches').select('id').eq('id',payload.coach_id).eq('college_id',payload.college_id).maybeSingle();if(check.error||!check.data)throw Error('Choose a coach associated with this school.')}
 if(payload.type==='Email Sent'&&payload.date){
  let query=c.from('interactions').select('source,gmail_message_id').eq('athlete_user_id',payload.athlete_user_id).eq('college_id',payload.college_id).eq('date',payload.date).eq('type','Email Sent');
  if(payload.coach_id)query=query.or('coach_id.eq.'+payload.coach_id+',source.eq.automatic');
  const check=await query.limit(100);if(check.error)throw Error('Could not check for an already logged email. Try again.');
  if(possibleDuplicateEmail(payload.type,check.data||[])&&!confirmDuplicate())return null;
 }
 const {data,error}=await c.from('interactions').insert({...payload,source:'manual'}).select('id,college_id,coach_id,type,initiated_by,date,date_precision,note,created_at').single();
 if(error||!data)throw Error(error?.message||'Could not save interaction.');
 let warning='',reminder=null;
 if(dueDate){
  try{const r=await c.from('reminders').insert({owner_user_id:payload.actor_user_id,athlete_user_id:payload.athlete_user_id,college_id:payload.college_id,coach_id:payload.coach_id,interaction_id:data.id,title:'Follow up after '+payload.type.toLowerCase(),due_date:dueDate,status:'open',reminder_kind:'manual'}).select('id,title,due_date,status,college_id,coach_id').single();
   if(r.error||!r.data)throw Error('Reminder not saved');reminder=r.data;
  }catch{warning='Interaction saved, but the reminder could not be saved. Add it separately; do not log the interaction again.'}
 }
 return {interaction:data,reminder,warning,message:warning||(reminder?'Interaction and follow-up reminder saved.':'Interaction saved.')};
}
