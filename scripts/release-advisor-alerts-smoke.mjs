import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const ts=createRequire(import.meta.url)('typescript');
const mod={exports:{}};
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
vm.runInNewContext(ts.transpileModule(read('lib/advisor-alerts.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,Set,String,Date,Promise});
const {loadAdvisorAlerts,markAdvisorAlertsRead}=mod.exports;
const rows=[
 ...Array.from({length:253},(_,i)=>({id:'a'+i,user_id:'me',kind:'advisor_coach_reply',read_at:null,data:{athlete_user_id:'approved'}})),
 {id:'revoked',user_id:'me',kind:'advisor_coach_reply',read_at:null,data:{athlete_user_id:'revoked'}},
 {id:'other',user_id:'other',kind:'advisor_coach_reply',read_at:null,data:{athlete_user_id:'approved'}},
 {id:'unrelated',user_id:'me',kind:'other_kind',read_at:null,data:{athlete_user_id:'approved'}}
];
const assignments=[{id:'1',advisor_user_id:'me',athlete_user_id:'approved',status:'active'},{id:'2',advisor_user_id:'me',athlete_user_id:'revoked',status:'revoked'}];
let fail=false;
const db={from(table){
 let selected=table==='notifications'?rows:assignments,patch=null;
 const q={select(){return q},update(p){patch=p;return q},eq(k,v){selected=selected.filter(r=>r[k]===v);return q},in(k,vs){selected=selected.filter(r=>vs.includes(r[k]));return q},is(k,v){selected=selected.filter(r=>(r[k]??null)===v);return q},order(){return q},range(a,b){return Promise.resolve({data:selected.slice(a,b+1),error:null})},then(resolve){if(fail)return resolve({error:new Error('write failed')});selected.forEach(r=>Object.assign(r,patch));return resolve({error:null})}};
 return q;
}};
let alerts=await loadAdvisorAlerts(db,'me');
assert.equal(alerts.length,253,'Pagination must not cap unread alerts at six or 250');
await markAdvisorAlertsRead(db,'me',['a0']);
assert.equal((await loadAdvisorAlerts(db,'me')).length,252);
const snapshot=(await loadAdvisorAlerts(db,'me')).map(a=>a.id);
rows.push({id:'new',user_id:'me',kind:'advisor_email_sent',read_at:null,data:{athlete_user_id:'approved'}});
await markAdvisorAlertsRead(db,'me',[...snapshot,'revoked','other','unrelated']);
assert.equal(JSON.stringify((await loadAdvisorAlerts(db,'me')).map(a=>a.id)),'["new"]');
for(const id of ['revoked','other','unrelated','new'])assert.equal(rows.find(r=>r.id===id).read_at,null);
fail=true;
await assert.rejects(markAdvisorAlertsRead(db,'me',['new']),/write failed/);
assert.equal(rows.find(r=>r.id==='new').read_at,null);
const ui=read('components/AdvisorCommunicationAlerts.tsx');
assert.match(ui,/Mark all as read/);assert.match(ui,/You're all caught up/);assert.match(ui,/clear\(alerts\.map\(a=>a\.id\),communications\)/);
assert.match(ui,/await markAdvisorAlertsRead/);assert.match(ui,/if\(success&&href\)/);
console.log('Advisor alerts: individual and bulk read, pagination, scope isolation, new-alert preservation and error handling passed.');

const center=read('components/AlertsCenter.tsx'),settings=read('components/AlertSettings.tsx'),shell=read('components/AppShell.tsx');
const alertMod={exports:{}};
vm.runInNewContext(ts.transpileModule(read('lib/alerts-center.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:alertMod,exports:alertMod.exports,Set,String,Date,Promise,encodeURIComponent});
const {projectAlert,inAppEnabled,phoneEnabled}=alertMod.exports;
const base={id:'id',kind:'advisor_coach_reply',title:'Coach reply',body:'private',data:{athlete_user_id:'approved'},url:null,read_at:null,dismissed_at:null};
assert.equal(projectAlert(base,'parent','me',new Set(['approved'])),null);
assert.equal(projectAlert(base,'advisor','me',new Set()),null);
assert.equal(projectAlert(base,'advisor','me',new Set(['approved'])).category,'coach_reply');
assert.equal(projectAlert({...base,dismissed_at:'now'},'advisor','me',new Set(['approved'])),null);
assert.equal(projectAlert({...base,kind:'coach_email'},'athlete','me',new Set()),null);
assert.equal(projectAlert({...base,kind:'offer_deadline'},'athlete','me',new Set()),null);
assert.equal(projectAlert({...base,kind:'message'},'parent','me',new Set()).body,null);
assert.equal(inAppEnabled({in_app_preferences:{messages:false}},'messages'),false);
assert.equal(phoneEnabled({messages:true},'messages'),true);
assert.equal(phoneEnabled({},'offers'),false);
assert.match(center,/Mark all as read/);assert.match(center,/View All Alerts/);assert.match(center,/Dismiss alert/);
assert.match(settings,/showModal/);assert.match(settings,/in_app_preferences/);assert.match(settings,/advisor_daily_digest/);
assert.match(shell,/!preview.active&&!platformContext/);assert.match(shell,/AlertsCenter/);
console.log('Shared alerts: recipient scope, advisor revocation, legacy Gmail labeling, channel preferences and history controls verified.');

const worker=read('supabase/functions/rebels-notification-worker/index.ts'),google=read('lib/google-workspace.ts');
assert.match(worker,/o\.status='considering' and o\.deadline_kind='fixed'/);
assert.match(worker,/a\.status='going' and e\.date between current_date and current_date\+3/);
assert.match(worker,/Add a debrief if you attended/);
assert.match(worker,/not exists\(select 1 from public.event_debriefs/);
assert.match(worker,/m\.sender_user_id<>t\.recipient_user_id and m\.read_at is null/);
assert.match(worker,/prefs\.phone_preferences/);
assert.match(worker,/advisor_user_id=.*athlete_user_id=.*status='active'/);
assert.match(google,/service==='gmail'&&tokens.error==='invalid_grant'/);
console.log('Alert generation source contracts: actual deadlines, RSVP dates, conditional debriefs, support responses, explicit OAuth errors and phone preferences verified.');

assert.match(read('app/messages/page.tsx'),/conversations.find\(\(x:any\)=>String\(x.id\)===id\)/);assert.match(read('lib/advisor-alerts.ts'),/is\('dismissed_at',null\)/);

const {resolveAlert,categoriesFor,alertDateGroup}=alertMod.exports;
const id='00000000-0000-0000-0000-000000000001';
const sources={reminders:new Map(),tasks:new Map(),assignments:new Map(),offers:new Map(),rsvps:new Map(),events:new Map(),debriefs:new Set(),pendingParents:false,pendingInvites:new Set(),googleConnected:false};
const reminder={...base,kind:'reminder',data:{reminder_id:id},created_at:'2026-12-07T12:00:00Z',action:'Review'};
assert.equal(resolveAlert(reminder,sources,'2026-12-08').resolved,true);
sources.reminders.set(id,{status:'completed',due_date:'2026-12-07'});assert.equal(resolveAlert(reminder,sources,'2026-12-08').resolved,true);
sources.reminders.set(id,{status:'open',due_date:'2026-12-07',title:'Current reminder'});assert.equal(resolveAlert(reminder,sources,'2026-12-08').title,'Overdue recruiting reminder');
sources.assignments.set(id,{status:'active'});assert.equal(resolveAlert({...reminder,kind:'advisor_activity',title:'Advisor request',data:{assignment_id:id}},sources,'2026-12-08').resolved,true);
assert.equal(resolveAlert({...reminder,kind:'access_request',title:'Parent / Guardian connection confirmation',data:{}},sources,'2026-12-08').resolved,true);
assert.equal(resolveAlert({...reminder,kind:'google_connection',data:{resolved:true}},sources,'2026-12-08').resolved,true);
assert.equal(resolveAlert({...reminder,kind:'event_upcoming',data:{event_id:id}},sources,'2026-12-08').resolved,true);
assert.equal(resolveAlert({...reminder,kind:'offer_deadline',data:{offer_id:id}},sources,'2026-12-08').resolved,true);
assert(!categoriesFor('athlete').includes('coach_history'));
assert.equal(alertDateGroup('2026-12-08T12:00:00Z',new Date('2026-12-08T12:00:00Z')),'Today');
assert.match(center,/useState<'all'\|'unread'>\('unread'\)/);assert.match(center,/Dismiss All Read Alerts/);assert.match(center,/WorkspaceTabs/);assert.match(worker,/if\(kind==='coach_email'\)return false/);
console.log('Alert polish: legacy email exclusion, resolved source checks, date groups, bulk read dismissal and shared tabs passed.');

assert.match(worker,/if\(!await stillActionable\(notification\)\)/);assert.match(worker,/dismissed_at is null and scheduled_for<=now/);assert.match(read('app/api/google/callback/route.ts'),/data:\{resolved:true\}/);assert(!read('components/PushNotificationSettings.tsx').includes('Historical coach-email alerts'));

const {messageAlertSourceId,enrichMessageAlert}=alertMod.exports;const messageId='00000000-0000-0000-0000-000000000002',conversationId='00000000-0000-0000-0000-000000000003';const msg={...base,kind:'message',data:{conversation_id:conversationId},dedupe_key:'message:'+messageId+':me',action:'Open Messages',created_at:'2026-12-08T12:00:00Z'};const messageSources=new Map([[messageId,{conversation_id:conversationId,sender_user_id:'sender'}]]),messageProfiles=new Map([['sender',{full_name:'Test Advisor'}]]);assert.equal(messageAlertSourceId(msg,'another'),'');assert.equal(enrichMessageAlert(msg,'me',new Set([conversationId]),messageSources,messageProfiles).title,'New message from Test Advisor');assert.equal(enrichMessageAlert(msg,'me',new Set([conversationId]),messageSources,messageProfiles).href,'/messages?conversation='+conversationId);assert.equal(enrichMessageAlert(msg,'me',new Set(),messageSources,messageProfiles).resolved,true);assert(center.includes("if(a.kind==='message')"));console.log('Authorized sender identity, exact conversation links and unavailable conversation safeguards passed.');
