// All reads and writes run with the signed-in user's Supabase session.
export const advisorAlertKinds=['advisor_coach_reply','advisor_email_sent'];
export type AdvisorAlert={id:string;title:string;body:string|null;url:string|null;created_at:string;data:unknown};
export function scopedUnreadAlerts(rows:AdvisorAlert[],ids:string[]){
 const allowed=new Set(ids);
 return rows.filter(row=>allowed.has(String((row.data as {athlete_user_id?:string}|null)?.athlete_user_id||'')));
}
async function pages<T>(query:()=>any):Promise<T[]>{
 const rows:T[]=[];
 for(let start=0;;start+=200){
  const result=await query().range(start,start+199);
  if(result.error)throw result.error;
  const page=result.data||[];
  rows.push(...page);
  if(page.length<200)return rows;
 }
}
export async function loadAdvisorAlerts(db:any,userId:string){
 const [rows,assignments]=await Promise.all([
  pages<AdvisorAlert>(()=>db.from('notifications').select('id,title,body,url,created_at,data').eq('user_id',userId).in('kind',advisorAlertKinds).is('read_at',null).is('dismissed_at',null).order('created_at',{ascending:false}).order('id',{ascending:false})),
  pages<{athlete_user_id:string}>(()=>db.from('athlete_advisor_assignments').select('athlete_user_id').eq('advisor_user_id',userId).eq('status','active').order('athlete_user_id').order('id'))
 ]);
 return scopedUnreadAlerts(rows,assignments.map(a=>String(a.athlete_user_id)));
}
export async function markAdvisorAlertsRead(db:any,userId:string,snapshotIds:string[]){
 if(!snapshotIds.length)return;
 // Recheck scope and unread state, but never clear alerts arriving after the user's selection.
 const snapshot=new Set(snapshotIds);
 const ids=(await loadAdvisorAlerts(db,userId)).filter(row=>snapshot.has(row.id)).map(row=>row.id);
 const readAt=new Date().toISOString();
 for(let start=0;start<ids.length;start+=50){
  const result=await db.from('notifications').update({read_at:readAt}).eq('user_id',userId).in('kind',advisorAlertKinds).is('read_at',null).in('id',ids.slice(start,start+50));
  if(result.error)throw result.error;
 }
}
