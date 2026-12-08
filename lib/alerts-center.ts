// Recipient-owned alert history. Never mark the underlying recruiting work complete.
export type AlertRole='athlete'|'parent'|'advisor'|'admin';
export type AlertCategory='messages'|'tasks'|'reminders'|'events'|'offers'|'access'|'support'|'google'|'coach_reply'|'email_sent'|'general';
export type AlertRow={id:string;kind:string;title:string;body:string|null;url:string|null;created_at:string;read_at:string|null;dismissed_at:string|null;data:any;dedupe_key?:string|null};
export type AlertItem=AlertRow&{category:AlertCategory;href:string;action:string;resolved?:boolean};
export const refreshAlerts='rltnl:alerts-changed';
export const categoryLabels:Record<AlertCategory,string>={messages:'Messages',tasks:'Recruiting Tasks',reminders:'Reminders & Follow-Ups',events:'Recruiting Events',offers:'Offers & Deadlines',access:'Support Team Activity',support:'RLTNL Support',google:'Google Connection',coach_reply:'Recorded coach replies',email_sent:'Athlete emails sent',general:'Account updates'};
export const legacyPhoneKeys:Partial<Record<AlertCategory,string>>={messages:'messages',tasks:'tasks',reminders:'reminders',access:'advisor_activity'};
export const preferenceFields='messages,tasks,reminders,advisor_activity,coach_emails,advisor_coach_reply_alerts,advisor_email_sent_alerts,advisor_daily_digest,in_app_preferences,phone_preferences';
export function categoriesFor(role:AlertRole):AlertCategory[]{return ['messages','tasks','reminders',...(role==='athlete'?['events','offers','google'] as AlertCategory[]:[]),'access','support',...(role==='advisor'||role==='admin'?['coach_reply','email_sent'] as AlertCategory[]:[]),'general']}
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
  return null; // Legacy Gmail records belong in Journey, not notifications.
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

export type AlertSources={reminders:Map<string,any>;tasks:Map<string,any>;assignments:Map<string,any>;offers:Map<string,any>;rsvps:Map<string,any>;events:Map<string,any>;debriefs:Set<string>;pendingParents:boolean;pendingInvites:Set<string>;googleConnected?:boolean};
export function alertDateGroup(date:string,now=new Date()){
 const local=(d:Date)=>d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate();
 const yesterday=new Date(now);yesterday.setDate(yesterday.getDate()-1);
 const value=new Date(date);return local(value)===local(now)?'Today':local(value)===local(yesterday)?'Yesterday':'Earlier';
}
export function resolveAlert(a:AlertItem,s:AlertSources,today:string):AlertItem{
 const d=a.data||{};let resolved=false,title=a.title,body=a.body;
 switch(a.kind){
 case 'reminder':{const row=s.reminders.get(String(d.reminder_id));if(safeId(d.reminder_id)){resolved=!row||row.status!=='open'||!row.due_date||row.due_date>today;if(!resolved){title=row.due_date<today?'Overdue recruiting reminder':'Recruiting reminder due today';body=row.title}}break}
 case 'task':if(safeId(d.task_id)){const row=s.tasks.get(String(d.task_id));resolved=!row||row.status!=='open'}break;
 case 'advisor_activity':if(safeId(d.assignment_id)&&/request|invitation/i.test(a.title)){resolved=s.assignments.get(String(d.assignment_id))?.status!=='pending'}break;
 case 'access_request':
  if(/request|connection confirmation|invitation/i.test(a.title)&&! /confirmed|accepted|revoked|declined/i.test(a.title)){
   resolved=safeId(d.invitation_id)?!s.pendingInvites.has(d.invitation_id):a.href==='/support-invitations'?s.pendingInvites.size===0:!s.pendingParents;
  }break;
 case 'offer_deadline':{const row=s.offers.get(String(d.offer_id));resolved=!row||row.status!=='considering'||row.deadline_kind!=='fixed'||!row.decision_deadline||row.decision_deadline<today||row.decision_deadline!==d.deadline&&!!d.deadline; if(!resolved)body='Decision deadline: '+row.decision_deadline;break}
 case 'event_upcoming':case 'event_followup':{const id=String(d.event_id),event=s.events.get(id),rsvp=s.rsvps.get(id);resolved=!event||rsvp?.status!=='going'||(a.kind==='event_upcoming'?event.date<today:event.date>=today||s.debriefs.has(id))||!!d.event_date&&d.event_date!==event?.date;break}
 case 'google_connection':resolved=d.resolved===true;if(resolved)title='Google connection restored';break;
 }
 return {...a,title,body,...(resolved?{resolved:true,read_at:a.read_at||a.created_at,action:''}:{})};
}
async function sourceRows(db:any,table:string,fields:string,ids:string[],key='id',scope?:(q:any)=>any){
 const result:any[]=[];for(let i=0;i<ids.length;i+=100){let q=db.from(table).select(fields).in(key,ids.slice(i,i+100));if(scope)q=scope(q);const r=await q;if(r.error)throw r.error;result.push(...(r.data||[]))}return result;
}
const by=(rows:any[],key='id')=>new Map<string,any>(rows.map(r=>[String(r[key]),r]));
async function alertSources(db:any,userId:string,items:AlertItem[]):Promise<AlertSources>{
 const ids=(k:string,kinds:string[])=>[...new Set(items.filter(a=>kinds.includes(a.kind)).map(a=>safeId(a.data?.[k])).filter(Boolean))];
 const eids=ids('event_id',['event_upcoming','event_followup']);
 const access=items.some(a=>a.kind==='access_request');
 const [reminders,tasks,assignments,offers,rsvps,events,debriefs,parents,invites]=await Promise.all([
 sourceRows(db,'reminders','id,status,due_date,title',ids('reminder_id',['reminder']),'id',q=>q.eq('owner_user_id',userId)),
 sourceRows(db,'advisor_tasks','id,status',ids('task_id',['task']),'id',q=>q.eq('assigned_to_user_id',userId)),
 sourceRows(db,'athlete_advisor_assignments','id,status',ids('assignment_id',['advisor_activity']),'id',q=>q.or('athlete_user_id.eq.'+userId+',advisor_user_id.eq.'+userId)),
 sourceRows(db,'athlete_school_offers','id,status,deadline_kind,decision_deadline',ids('offer_id',['offer_deadline']),'id',q=>q.eq('athlete_user_id',userId)),
 sourceRows(db,'athlete_events','event_id,status',eids,'event_id',q=>q.eq('athlete_user_id',userId)),
 sourceRows(db,'events','id,date',eids),
 sourceRows(db,'event_debriefs','event_id',eids,'event_id',q=>q.eq('athlete_user_id',userId)),
 access?pages<any>(()=>db.from('parent_guardian_access').select('id').or('athlete_user_id.eq.'+userId+',parent_user_id.eq.'+userId).eq('status','pending').order('id')):Promise.resolve([]),
 // Invitation recipient visibility is separately protected by RLS.
 access?fetch('/api/support-invitations',{cache:'no-store'}).then(async (res):Promise<{id:string;status:string}[]>=>{if(!res.ok)throw Error('Invitation status unavailable');const body=await res.json();const incoming:unknown=body.incoming;if(!Array.isArray(incoming))throw Error('Invalid invitation response');return incoming.filter((r):r is {id:string;status:string}=>!!r&&typeof r.id==='string'&&r.status==='pending')}):Promise.resolve<{id:string;status:string}[]>([])
 ]);
 return {reminders:by(reminders),tasks:by(tasks),assignments:by(assignments),offers:by(offers),rsvps:by(rsvps,'event_id'),events:by(events),debriefs:new Set(debriefs.map(r=>String(r.event_id))),pendingParents:parents.length>0,pendingInvites:new Set(invites.map(r=>String(r.id))),googleConnected:false};
}

// Resolve sender from the actual accessible message, not notification preview text.
export function messageAlertSourceId(row:AlertRow,userId:string){
 const parts=String(row.dedupe_key||'').split(':');
 return parts.length===3&&parts[0]==='message'&&parts[2]===userId?safeId(parts[1]):'';
}
export function enrichMessageAlert(a:AlertItem,userId:string,memberIds:Set<string>,messages:Map<string,any>,profiles:Map<string,any>):AlertItem{
 if(a.kind!=='message')return a;
 const conv=safeId(a.data?.conversation_id);
 if(!conv||!memberIds.has(conv))return {...a,href:'/messages',title:'Recruiting message',action:'',resolved:true,read_at:a.read_at||a.created_at};
 const message=messages.get(messageAlertSourceId(a,userId));
 if(!message||message.conversation_id!==conv||message.sender_user_id===userId)return a;
 const name=String(profiles.get(String(message.sender_user_id))?.full_name||'').trim();
 return {...a,title:name?'New message from '+name:'New recruiting message',href:'/messages?conversation='+conv,action:'Open Conversation'};
}
async function enrichMessageAlerts(db:any,userId:string,items:AlertItem[]){
 const alerts=items.filter(a=>a.kind==='message');if(!alerts.length)return items;
 const convs=[...new Set(alerts.map(a=>safeId(a.data?.conversation_id)).filter(Boolean))];
 const members=await sourceRows(db,'advisor_conversation_members','conversation_id',convs,'conversation_id',q=>q.eq('user_id',userId));
 const memberIds=new Set<string>(members.map(m=>String(m.conversation_id)));
 const ids=[...new Set(alerts.filter(a=>memberIds.has(safeId(a.data?.conversation_id))).map(a=>messageAlertSourceId(a,userId)).filter(Boolean))];
 const messages=await sourceRows(db,'advisor_messages','id,conversation_id,sender_user_id',ids);
 const senderIds=[...new Set<string>(messages.filter(m=>memberIds.has(String(m.conversation_id))&&m.sender_user_id!==userId).map(m=>String(m.sender_user_id)))];
 const profiles=await sourceRows(db,'profiles','id,full_name',senderIds);
 return items.map(a=>enrichMessageAlert(a,userId,memberIds,by(messages),by(profiles)));
}
export async function loadAlerts(db:any,userId:string,role:AlertRole){
 const [rows,prefs,assignments]=await Promise.all([
  pages<AlertRow>(()=>db.from('notifications').select('id,kind,title,body,url,created_at,read_at,dismissed_at,data,dedupe_key').eq('user_id',userId).is('dismissed_at',null).lte('scheduled_for',new Date().toISOString()).order('created_at',{ascending:false}).order('id',{ascending:false})),
  db.from('notification_preferences').select(preferenceFields).eq('user_id',userId).maybeSingle(),
  role==='advisor'||role==='admin'?pages<{athlete_user_id:string}>(()=>db.from('athlete_advisor_assignments').select('athlete_user_id').eq('advisor_user_id',userId).eq('status','active').order('athlete_user_id').order('id')):Promise.resolve([])
 ]);
 if(prefs.error)throw prefs.error;
 const approved=new Set(assignments.map(a=>a.athlete_user_id));
 const items=await enrichMessageAlerts(db,userId,rows.map(r=>projectAlert(r,role,userId,approved)).filter((x):x is AlertItem=>!!x));
 // Muting in-app notifications hides them from the unread count and list, not from recruiting records.
 const sources=await alertSources(db,userId,items);const now=new Date();const today=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
 return {items:items.filter(r=>inAppEnabled(prefs.data,r.category)).map(r=>resolveAlert(r,sources,today)),prefs:prefs.data||{}};
}
export async function updateAlertState(db:any,userId:string,role:AlertRole,ids:string[],action:'read'|'unread'|'dismiss'|'dismiss_read'){
 const chosen=new Set(ids);const {items}=await loadAlerts(db,userId,role);
 const allowed=items.filter(r=>chosen.has(r.id)&&(action!=='unread'||!r.resolved)&&(action!=='dismiss_read'||!!r.read_at)).map(r=>r.id);
 const now=new Date().toISOString();const patch=(action==='dismiss'||action==='dismiss_read')?{dismissed_at:now}: {read_at:action==='read'?now:null};
 for(let start=0;start<allowed.length;start+=50){const batch=allowed.slice(start,start+50);const result=await db.from('notifications').update(patch).eq('user_id',userId).is('dismissed_at',null).in('id',batch).select('id');if(result.error||result.data?.length!==batch.length)throw Error('Some alerts could not be updated.')}
}
