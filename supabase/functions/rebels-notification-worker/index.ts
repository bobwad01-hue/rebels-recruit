import postgres from 'npm:postgres@3.4.5';
import webpush from 'npm:web-push@3.6.7';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { max: 1, prepare: false });
const VAPID_PUBLIC_KEY = 'BMBT6hH2_JTlpzZwVR3P2WWHov3-htCifqaJXDKBb77SiQvTClLPzGhvqw9G6rio-aYhiXfhapWhIEOm5BO9dgI';
const VAPID_SUBJECT = 'https://www.rltnl.com';

async function getSecret(name: string) {
  const rows = await sql<{ decrypted_secret: string }[]>`select decrypted_secret from vault.decrypted_secrets where name = ${name} limit 1`;
  return rows[0]?.decrypted_secret ?? null;
}

async function queueDueNotifications() {
  await sql`
    insert into public.notifications (user_id,title,body,kind,url,data,dedupe_key)
    select r.owner_user_id,
      case when r.due_date < current_date then 'Overdue recruiting reminder' else 'Recruiting reminder due today' end,
      r.title,'reminder','/reminders',jsonb_build_object('reminder_id',r.id),
      'reminder-due:'||r.id::text||':'||r.due_date::text
    from public.reminders r
    where r.status='open' and r.owner_user_id is not null and r.due_date<=current_date
    on conflict do nothing
  `;

  await sql`
    insert into public.notifications (user_id,title,body,kind,url,data,dedupe_key)
    select t.assigned_to_user_id,
      case when t.due_date < current_date then 'Overdue recruiting task' else 'Recruiting task due today' end,
      t.title,'task','/advisors/tasks',jsonb_build_object('task_id',t.id),
      'task-due:'||t.id::text||':'||t.due_date::text
    from public.advisor_tasks t
    where t.status='open' and t.assigned_to_user_id is not null and t.due_date is not null and t.due_date<=current_date
    on conflict do nothing
  `;
}

// New scheduled alerts use existing authoritative athlete-owned records and stable dedupe keys.
async function queueRecruitingAlerts(){
 await sql`
 insert into public.notifications(user_id,title,body,kind,url,data,dedupe_key)
 select o.athlete_user_id,'Offer decision deadline approaching',c.name||' · '||to_char(o.decision_deadline,'FMMonth FMDD, YYYY'),'offer_deadline','/offers?school='||o.college_id::text,jsonb_build_object('athlete_user_id',o.athlete_user_id,'college_id',o.college_id,'offer_id',o.id,'deadline',o.decision_deadline),'offer-deadline:'||o.id::text||':'||o.decision_deadline::text
 from public.athlete_school_offers o join public.colleges c on c.id=o.college_id join public.profiles p on p.id=o.athlete_user_id
 where p.account_status='active' and p.registration_status='active' and o.status='considering' and o.deadline_kind='fixed' and o.decision_deadline between current_date and current_date+7
 on conflict do nothing
 `;
 await sql`
 insert into public.notifications(user_id,title,body,kind,url,data,dedupe_key)
 select a.athlete_user_id,'Upcoming recruiting event',e.name||' · '||to_char(e.date,'FMMonth FMDD, YYYY'),'event_upcoming','/events/'||e.id::text||'/prep',jsonb_build_object('athlete_user_id',a.athlete_user_id,'event_id',e.id,'event_date',e.date),'event-upcoming:'||e.id::text||':'||e.date::text
 from public.athlete_events a join public.events e on e.id=a.event_id join public.profiles p on p.id=a.athlete_user_id
 where p.account_status='active' and p.registration_status='active' and a.status='going' and e.date between current_date and current_date+3
 on conflict do nothing
 `;
 await sql`
 insert into public.notifications(user_id,title,body,kind,url,data,dedupe_key)
 select a.athlete_user_id,'Review past recruiting event',e.name||' · Add a debrief if you attended.','event_followup','/events/'||e.id::text||'/prep',jsonb_build_object('athlete_user_id',a.athlete_user_id,'event_id',e.id,'event_date',e.date),'event-debrief:'||e.id::text||':'||e.date::text
 from public.athlete_events a join public.events e on e.id=a.event_id join public.profiles p on p.id=a.athlete_user_id
 where p.account_status='active' and p.registration_status='active' and a.status='going' and e.date between current_date-14 and current_date-1
 and (e.name||' '||coalesce(e.type,'')) ~* '(camp|visit|showcase|prospect|recruit)'
 and not exists(select 1 from public.event_debriefs d where d.athlete_user_id=a.athlete_user_id and d.event_id=e.id)
 on conflict do nothing
 `;
 await sql`
 insert into public.notifications(user_id,title,body,kind,url,data,dedupe_key)
 select t.recipient_user_id,'New response from RLTNL Support','A support conversation has a new response.','support_reply','/messages?tab=support&platformThread='||t.id::text,jsonb_build_object('thread_id',t.id,'entry_id',m.id),'support-reply:'||m.id::text
 from public.platform_message_entries m join public.platform_message_threads t on t.id=m.thread_id join public.profiles p on p.id=t.recipient_user_id
 where p.account_status='active' and p.registration_status='active' and t.recipient_deleted_at is null and m.sender_user_id<>t.recipient_user_id and m.read_at is null
 on conflict do nothing
 `;
}
function preferenceEnabled(kind:string,prefs:Record<string,any>){
  if(kind==='message')return prefs.messages!==false;
  if(kind==='coach_email')return false;
  if(kind==='task')return prefs.tasks!==false;
  if(kind==='reminder')return prefs.reminders!==false;
  if(kind==='advisor_activity'||kind==='access_request')return prefs.advisor_activity!==false;
  const category:Record<string,string>={advisor_coach_reply:'coach_reply',advisor_email_sent:'email_sent',offer_deadline:'offers',event_upcoming:'events',event_followup:'events',support_reply:'support',google_connection:'google'};
  const c=category[kind];
  if(c)return prefs.phone_preferences?.[c]??(c==='coach_reply'||c==='email_sent');
  return true;
}

// A delayed push must not resurrect a completed or cancelled obligation.
async function stillActionable(n:any){
 const d=n.data||{},uid=n.user_id;
 if(n.kind==='google_connection')return d.resolved!==true;
 if(n.kind==='reminder'&&d.reminder_id)return !!(await sql`select 1 from public.reminders where id::text=${String(d.reminder_id)} and owner_user_id=${uid} and status='open' and due_date<=current_date limit 1`).length;
 if(n.kind==='task'&&d.task_id)return !!(await sql`select 1 from public.advisor_tasks where id::text=${String(d.task_id)} and assigned_to_user_id=${uid} and status='open' limit 1`).length;
 if(n.kind==='advisor_activity'&&d.assignment_id&&/request|invitation/i.test(n.title))return !!(await sql`select 1 from public.athlete_advisor_assignments where id::text=${String(d.assignment_id)} and (athlete_user_id=${uid} or advisor_user_id=${uid}) and status='pending' limit 1`).length;
 if(n.kind==='access_request'&&/request|connection confirmation|invitation/i.test(n.title)&&!/confirmed|accepted|revoked|declined/i.test(n.title)){
  if(n.url==='/support-invitations')return !!(await sql`select 1 from public.support_invitations i join auth.users u on lower(u.email)=lower(i.email) where u.id=${uid} and u.email_confirmed_at is not null and i.status='pending' and i.expires_at>now() and (i.id::text=${String(d.invitation_id||'')} or ${!d.invitation_id}) limit 1`).length;
  return !!(await sql`select 1 from public.parent_guardian_access where (athlete_user_id=${uid} or parent_user_id=${uid}) and status='pending' limit 1`).length;
 }
 if(n.kind==='offer_deadline')return !!(await sql`select 1 from public.athlete_school_offers where id::text=${String(d.offer_id||'')} and athlete_user_id=${uid} and status='considering' and deadline_kind='fixed' and decision_deadline>=current_date and (${!d.deadline} or decision_deadline::text=${String(d.deadline||'')}) limit 1`).length;
 if(n.kind==='event_upcoming'||n.kind==='event_followup')return !!(await sql`select 1 from public.athlete_events a join public.events e on e.id=a.event_id where e.id::text=${String(d.event_id||'')} and a.athlete_user_id=${uid} and a.status='going' and (${!d.event_date} or e.date::text=${String(d.event_date||'')}) and ((${n.kind==='event_upcoming'} and e.date>=current_date) or (${n.kind==='event_followup'} and e.date<current_date and not exists(select 1 from public.event_debriefs b where b.event_id=e.id and b.athlete_user_id=${uid}))) limit 1`).length;
 return true;
}
async function processNotification(notification:any){
  if(!await stillActionable(notification)){
    await sql`update public.notifications set push_sent_at=now(),push_error=null where id=${notification.id}`;
    return {id:notification.id,sent:0,skipped:true};
  }
  const prefsRows=await sql<any[]>`select messages,coach_emails,tasks,reminders,advisor_activity,phone_preferences from public.notification_preferences where user_id=${notification.user_id} limit 1`;
  const prefs=prefsRows[0]??{};
  if(!preferenceEnabled(notification.kind,prefs)){
    await sql`update public.notifications set push_sent_at=now(),push_error=null where id=${notification.id}`;
    return {id:notification.id,sent:0,skipped:true};
  }

  // Recheck athlete-approved communication scope before delivering to a phone.
  if(notification.kind==='advisor_coach_reply'||notification.kind==='advisor_email_sent'){
    const aid=notification.data?.athlete_user_id;
    const valid=typeof aid==='string'&&/^[0-9a-f-]{36}$/i.test(aid)?await sql<any[]>`select 1 from public.athlete_advisor_assignments where advisor_user_id=${notification.user_id} and athlete_user_id=${aid} and status='active' limit 1`: [];
    if(!valid.length){await sql`update public.notifications set push_sent_at=now(),push_error=null where id=${notification.id}`;return {id:notification.id,sent:0,skipped:true}}
  }
  const subscriptions=await sql<any[]>`
    select id,endpoint,p256dh,auth
    from public.push_subscriptions
    where user_id=${notification.user_id}
      and coalesce(user_agent,'') ~* '(iphone|ipod|android.*mobile|windows phone)'
  `;
  if(!subscriptions.length){
    await sql`update public.notifications set push_sent_at=now(),push_error='No phone push subscription for this user' where id=${notification.id}`;
    return {id:notification.id,sent:0,skipped:true};
  }

  const payload=JSON.stringify({
    title:notification.title||'RLTNL Recruiting',
    body:notification.body||'You have a new recruiting update.',
    url:notification.url||'/dashboard',
    kind:notification.kind||'general',
    data:notification.data||{}
  });

  let sent=0;const errors:string[]=[];
  for(const subscription of subscriptions){
    try{
      await webpush.sendNotification(
        {endpoint:subscription.endpoint,keys:{p256dh:subscription.p256dh,auth:subscription.auth}},
        payload,
        {TTL:3600,urgency:notification.kind==='message'||notification.kind==='coach_email'?'high':'normal'}
      );
      sent++;
      await sql`update public.push_subscriptions set last_seen_at=now(),updated_at=now() where id=${subscription.id}`;
    }catch(error:any){
      const status=Number(error?.statusCode||0);
      errors.push(String(error?.body||error?.message||error));
      if(status===404||status===410)await sql`delete from public.push_subscriptions where id=${subscription.id}`;
    }
  }

  await sql`update public.notifications set push_sent_at=now(),push_error=${errors.length?errors.slice(0,2).join(' | ').slice(0,1000):null} where id=${notification.id}`;
  return {id:notification.id,sent,errors:errors.length};
}

Deno.serve(async(req)=>{
  try{
    const configuredSecret=await getSecret('rebels_notification_cron_secret');
    if(!configuredSecret||req.headers.get('x-rebels-cron-secret')!==configuredSecret)return Response.json({error:'Unauthorized'},{status:401});
    const privateKey=await getSecret('rebels_vapid_private_key');
    if(!privateKey)return Response.json({error:'VAPID private key is not configured'},{status:500});
    webpush.setVapidDetails(VAPID_SUBJECT,VAPID_PUBLIC_KEY,privateKey);

    const body=await req.json().catch(()=>({}));
    const notificationId=body?.notification_id;
    // Only the scheduled batch runs generators, not each insert-triggered invocation.
    if(!notificationId){await queueDueNotifications();await queueRecruitingAlerts();}
    const notifications=notificationId
      ? await sql<any[]>`select id,user_id,title,body,kind,url,data from public.notifications where id=${notificationId} and push_sent_at is null and dismissed_at is null and scheduled_for<=now()`
      : await sql<any[]>`select id,user_id,title,body,kind,url,data from public.notifications where push_sent_at is null and dismissed_at is null and scheduled_for<=now() order by created_at asc limit 100`;

    const results=[];
    for(const notification of notifications)results.push(await processNotification(notification));
    return Response.json({ok:true,processed:results.length,results});
  }catch(error:any){
    console.error('notification worker error',error);
    return Response.json({error:String(error?.message||error)},{status:500});
  }
});
