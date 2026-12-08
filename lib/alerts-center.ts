// Recipient-owned alert history. Never mark the underlying recruiting work complete.
export type AlertRole='athlete'|'parent'|'advisor'|'admin';
export type AlertCategory='messages'|'tasks'|'reminders'|'events'|'offers'|'access'|'support'|'google'|'coach_reply'|'email_sent'|'coach_history'|'general';
export type AlertRow={id:string;kind:string;title:string;body:string|null;url:string|null;created_at:string;read_at:string|null;dismissed_at:string|null;data:any};
export type AlertItem=AlertRow&{category:AlertCategory;href:string;action:string};
export const refreshAlerts='rltnl:alerts-changed';
export const categoryLabels:Record<AlertCategory,string>={messages:'Messages',tasks:'Recruiting tasks',reminders:'Reminders & follow-ups',events:'Recruiting events',offers:'Offers & deadlines',access:'Support Team activity',support:'RLTNL Support',google:'Google connection',coach_reply:'Recorded coach replies',email_sent:'Athlete emails sent',coach_history:'Historical coach emails',general:'Account updates'};
export const legacyPhoneKeys:Partial<Record<AlertCategory,string>>={messages:'messages',tasks:'tasks',reminders:'reminders',coach_history:'coach_emails',access:'advisor_activity'};
export const preferenceFields='messages,tasks,reminders,advisor_activity,coach_emails,advisor_coach_reply_alerts,advisor_email_sent_alerts,advisor_daily_digest,in_app_preferences,phone_preferences';
export function categoriesFor(role:AlertRole):AlertCategory[]{return ['messages','tasks','reminders',...(role==='athlete'?['events','offers','google','coach_history'] as AlertCategory[]:[]),'access','support',...(role==='advisor'||role==='admin'?['coach_reply','email_sent'] as AlertCategory[]:[]),'general']}
export function phoneEnabled(p:any,c:AlertCategory){const key=legacyPhoneKeys[c];if(key)return p?.[key]!==false;return p?.phone_preferences?.[c]??(c==='coach_reply'||c==='email_sent'||c==='general')}
export function inAppEnabled(p:any,c:AlertCategory){return p?.in_app_preferences?.[c]!==false}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const safeId=(id:any)=>typeof id==='string'&&uuid.test(id)?id:'';
export function projectAlert(row:AlertRow,role:AlertRole,userId:string,approved:Set<string>):AlertItem|null{
 const d=row.data||{};let category:AlertCategory,href:string,action:string,title=row.title,body=row.body;
 if(row.dismissed_at)return null;
 const staff=role==='advisor'||role==='admin';
 switch(row.kind){
 case 'advisor_coach_reply':case 'advisor_email_sent':
  if(!staff||!approved.has(String(d.athlete_user_id||'')))return null;
  category=row.kind==='advisor_coach_reply'?'coach_reply':'email_sent';href='/advisors/communications?player='+encodeURIComponent(d.athlete_user_id);if(row.url?.startsWith('/advisors/communications?'))href=row.url;action='Review Communications';break;
 case 'coach_email':
  if(role!=='athlete')return null;
  category='coach_history';title='Recorded coach email';body='Historical email record. RLTNL does not monitor your Gmail inbox.';href='/compose-email?tab=history';action='Review Email History';break;
 case 'message':category='messages';title='New recruiting message';body=null;href='/messages'+(safeId(d.conversation_id)?'?conversation='+d.conversation_id:'');action='Open Messages';break;
 case 'task':category='tasks';title='Recruiting task update';body=role==='athlete'&&(!d.athlete_user_id||d.athlete_user_id===userId)?row.body:null;href=staff?'/messages?tab=tasks':role==='parent'?'/parent/goals':'/game-plan';action='Review Tasks';break;
 case 'reminder':category='reminders';body=role==='athlete'?row.body:null;href=role==='athlete'?'/dashboard':role==='parent'?'/parent/goals':'/reminders';action='Review Reminders';break;
 case 'access_request':case 'advisor_activity':
  category='access';body=null;href=row.url==='/support-invitations'?'/support-invitations':role==='athlete'?'/manage-access#requests':role==='parent'?'/access-requests':role==='advisor'?'/advisors/access':'/access-requests';action='Review Access';break;
 case 'support_reply':
  category='support';title='New response from RLTNL Support';body=null;href='/messages?tab=support'+(safeId(d.thread_id)?'&platformThread='+d.thread_id:'');action='View Response';break;
 case 'offer_deadline':
  if(role!=='athlete'||d.athlete_user_id!==userId)return null;
  category='offers';href='/offers'+(safeId(d.college_id)?'?school='+d.college_id:'');action='Review Offer';break;
 case 'event_upcoming':case 'event_followup':
  if(role!=='athlete'||d.athlete_user_id!==userId)return null;
  category='events';href=safeId(d.event_id)?'/events/'+d.event_id+'/prep':'/events';action=row.kind==='event_upcoming'?'Open Event Prep':'Review Event';break;
 case 'google_connection':
  if(role!=='athlete')return null;
  category='google';href='/compose-email?tab=google';action='Review Google Connection';break;
 case 'general':
  // Only the existing account test alert is known to be safe in all role views.
  if(d.test!==true)return null;
  category='general';body=null;href='/settings#notifications';action='Notification Settings';break;
 default:return null;
 }
 return {...row,title,body,category,href,action};
}
export async function pages<T>(make:()=>any):Promise<T[]>{
 const rows:T[]=[];for(let start=0;;start+=200){const r=await make().range(start,start+199);if(r.error)throw r.error;const p=r.data||[];rows.push(...p);if(p.length<200)return rows}
}
export async function loadAlerts(db:any,userId:string,role:AlertRole){
 const [rows,prefs,assignments]=await Promise.all([
  pages<AlertRow>(()=>db.from('notifications').select('id,kind,title,body,url,created_at,read_at,dismissed_at,data').eq('user_id',userId).is('dismissed_at',null).lte('scheduled_for',new Date().toISOString()).order('created_at',{ascending:false}).order('id',{ascending:false})),
  db.from('notification_preferences').select(preferenceFields).eq('user_id',userId).maybeSingle(),
  role==='advisor'||role==='admin'?pages<{athlete_user_id:string}>(()=>db.from('athlete_advisor_assignments').select('athlete_user_id').eq('advisor_user_id',userId).eq('status','active').order('athlete_user_id').order('id')):Promise.resolve([])
 ]);
 if(prefs.error)throw prefs.error;
 const approved=new Set(assignments.map(a=>a.athlete_user_id));
 const items=rows.map(r=>projectAlert(r,role,userId,approved)).filter((x):x is AlertItem=>!!x);
 // Muting in-app notifications hides them from the unread count and list, not from recruiting records.
 return {items:items.filter(r=>inAppEnabled(prefs.data,r.category)),prefs:prefs.data||{}};
}
export async function updateAlertState(db:any,userId:string,role:AlertRole,ids:string[],action:'read'|'unread'|'dismiss'){
 const chosen=new Set(ids);const {items}=await loadAlerts(db,userId,role);
 const allowed=items.filter(r=>chosen.has(r.id)).map(r=>r.id);
 const now=new Date().toISOString();const patch=action==='dismiss'?{dismissed_at:now}: {read_at:action==='read'?now:null};
 for(let start=0;start<allowed.length;start+=50){const batch=allowed.slice(start,start+50);const result=await db.from('notifications').update(patch).eq('user_id',userId).is('dismissed_at',null).in('id',batch).select('id');if(result.error||result.data?.length!==batch.length)throw Error('Some alerts could not be updated.')}
}
