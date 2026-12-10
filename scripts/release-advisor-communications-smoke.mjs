import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Run the real TypeScript implementation without adding a runtime dependency
// or requiring a browser / database. This runs in Vercel's prebuild check.
const source = fs.readFileSync(new URL('../lib/advisor-communication-threads.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const context = { exports: {} };
vm.runInNewContext(compiled, context);
const { groupAdvisorCommunications, normalizedSubject } = context.exports;

const base = {
  athleteId: 'athlete-1', athleteName: 'Test Athlete', coachId: 'coach-1',
  coachName: 'Test Coach', collegeId: 'school-1', schoolName: 'Test University',
  direction: 'received', sentByAdvisor: false, subject: 'Recruiting follow-up',
  body: null, summary: 'Coach wrote back', timestamp: '2026-10-10T12:00:00Z',
  tracked: true, actionRequired: true, actionState: 'review', actionDecision: null,
  nextAction: 'Reply to coach', reviewed: true, source: 'gmail',
  gmailThreadId: 'gmail-thread-1', gmailMessageId: 'gmail-msg-1', senderEmail: null,
};
const msg = (id, changes = {}) => ({ ...base, id, ...changes });

assert.equal(normalizedSubject('Re: Fwd: RE: Recruiting follow-up'), 'recruiting follow-up');

const one = groupAdvisorCommunications([
  msg('received-1'),
  msg('received-2', { gmailMessageId: 'gmail-msg-2', timestamp: '2026-10-10T13:00:00Z' }),
]);
assert.equal(one.length, 1, 'Same Gmail thread must group together');
assert.equal(one[0].receivedCount, 2, 'Keep distinct received emails');
assert.equal(one[0].needsAttention, true, 'Open coach requests stay flagged');
assert.equal(one[0].needsReview, false, 'Reviewed is not the same as resolved');

const replied = groupAdvisorCommunications([
  msg('received-1'),
  msg('sent-1', { direction: 'sent', gmailMessageId: 'gmail-msg-3', timestamp: '2026-10-10T14:00:00Z', actionRequired: false }),
]);
assert.equal(replied.length, 1);
assert.equal(replied[0].needsAttention, false, 'A later sent reply removes unanswered-email count');
assert.equal(replied[0].sentCount, 1);

const distinct = groupAdvisorCommunications([
  msg('received-1'),
  msg('received-2', { gmailThreadId: 'gmail-thread-2', gmailMessageId: 'gmail-msg-2' }),
]);
assert.equal(distinct.length, 2, 'Never combine distinct Gmail threads by subject');

const linkedFallback = groupAdvisorCommunications([
  msg('received-1'),
  msg('sent-1', { direction: 'sent', subject: 'Re: Recruiting follow-up', gmailThreadId: null, gmailMessageId: null, timestamp: '2026-10-10T15:00:00Z', actionRequired: false }),
]);
assert.equal(linkedFallback.length, 1, 'Attach one unambiguous manually logged reply');

const ambiguous = groupAdvisorCommunications([
  msg('received-1'),
  msg('received-2', { gmailThreadId: 'gmail-thread-2', gmailMessageId: 'gmail-msg-2' }),
  msg('sent-1', { direction: 'sent', gmailThreadId: null, gmailMessageId: null, timestamp: '2026-10-10T15:00:00Z', actionRequired: false }),
]);
assert.equal(ambiguous.length, 3, 'Ambiguous fallback must not merge unrelated Gmail threads');

const generic = groupAdvisorCommunications([
  msg('received-1', { gmailThreadId: null, gmailMessageId: null, subject: 'Coach email' }),
  msg('received-2', { gmailThreadId: null, gmailMessageId: null, subject: 'Coach email' }),
]);
assert.equal(generic.length, 2, 'Generic subjects must not collapse separate messages');

const completed = groupAdvisorCommunications([msg('received-1', { actionState: 'completed' })]);
assert.equal(completed[0].needsAttention, false, 'Completed actions do not count as open');
const unread = groupAdvisorCommunications([msg('received-1', { reviewed: false })]);
assert.equal(unread[0].needsReview, true, 'Unreviewed open actions need athlete review');

const duplicate = groupAdvisorCommunications([
  msg('received-1'),
  msg('same-gmail-id', { gmailMessageId: 'gmail-msg-1' }),
]);
assert.equal(duplicate[0].messages.length, 1, 'Do not double-count one Gmail message');

// Test the exact email presentation and Gmail MIME metadata helpers used by
// the Advisor reader. These are pure functions; no live Gmail access required.
function loadTs(relativePath) {
  const code = fs.readFileSync(new URL(relativePath, import.meta.url), 'utf8');
  const js = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const scope = { exports: {}, URL };
  vm.runInNewContext(js, scope);
  return scope.exports;
}
const { formatRecruitingEmail, emailLinkParts, safeAttachmentMetadata } = loadTs('../lib/recruiting-email-display.ts');
const { extractGmailAttachmentMetadata } = loadTs('../lib/gmail-attachment-metadata.ts');

const rawCoachEmail = [
  'We have a fall skills academy. I have attached a flyer.',
  '',
  'Thanks a bunch,',
  '[cid:image001.png@sample]',
  'GO CATS!',
  'Coach Example',
  'Email: coach@example.edu<mailto:coach@example.edu>',
  'Softball<https://example.edu/sports/softball>',
].join('\n');
const formatted = formatRecruitingEmail(rawCoachEmail);
assert.ok(formatted.message.includes('attached a flyer'), 'Retain the coach message');
assert.ok(!formatted.message.includes('GO CATS'), 'Move closing into signature');
assert.ok(formatted.signature.includes('GO CATS'), 'Preserve signature');
assert.ok(!formatted.signature.includes('[cid:'), 'Hide inline CID markup in clean view');
assert.ok(formatted.signature.includes('coach@example.edu'), 'Keep email contact');
assert.ok(!formatted.signature.includes('mailto:'), 'Remove duplicated mailto markup');
assert.ok(formatted.signature.includes('https://example.edu/sports/softball'), 'Keep web links');
assert.equal(formatRecruitingEmail('Camps<https://example.edu/camp><https://example.edu/camp>').message, 'Camps — https://example.edu/camp', 'Deduplicate Outlook links');
assert.equal(formatted.attachmentMentioned, true, 'Flag mentioned but unverified attachments');
assert.ok(rawCoachEmail.includes('[cid:'), 'Saved original text remains intact');

const short = formatRecruitingEmail('Hi Coach,\nThanks for the invitation.');
assert.equal(short.signature, null, 'Do not invent a signature');
assert.equal(short.attachmentMentioned, false);

const links = emailLinkParts('Email coach@example.edu or https://example.edu/path.');
assert.ok(links.some(p => p.href === 'mailto:coach@example.edu'), 'Linkify mailto safely');
assert.ok(links.some(p => p.href === 'https://example.edu/path'), 'Linkify web URL without punctuation');
assert.ok(!emailLinkParts('javascript:alert(1)').some(p => p.href), 'Do not create script links');

const mime = {
  mimeType: 'multipart/mixed', parts: [
    { mimeType: 'text/plain', body: { data: 'text', size: 50 } },
    { mimeType: 'image/png', filename: 'signature.png', headers: [
      { name: 'Content-Disposition', value: 'inline' }, { name: 'Content-ID', value: '<image001>' },
    ], body: { attachmentId: 'private-google-id', size: 2500 } },
    { mimeType: 'application/pdf', filename: 'camp-flyer.pdf', headers: [
      { name: 'Content-Disposition', value: 'attachment' },
    ], body: { attachmentId: 'another-private-id', size: 60000 } },
  ],
};
const metadata = extractGmailAttachmentMetadata(mime);
assert.equal(metadata.attachmentMetadataChecked, true);
assert.equal(metadata.attachments.length, 2, 'Exclude text parts and include actual file parts');
assert.equal(metadata.attachments[0].inline, true, 'Inline image is not a regular attachment');
assert.equal(metadata.attachments[1].name, 'camp-flyer.pdf');
assert.ok(!JSON.stringify(metadata).includes('private-google-id'), 'Never expose Gmail attachment IDs');
const sanitized = safeAttachmentMetadata(metadata);
assert.equal(sanitized.attachments.length, 2);
assert.equal(sanitized.attachments[1].size, 60000);
assert.equal(safeAttachmentMetadata({ urls: [] }).checked, false, 'Legacy rows are unverified');
assert.equal(safeAttachmentMetadata({ attachments: [{ name: 'unverified.pdf' }] }).attachments.length, 0, 'Never show unverified file names');
assert.equal(extractGmailAttachmentMetadata(undefined).attachmentMetadataChecked, false);

console.log('Advisor Communications threading, email reader, and attachment metadata smoke tests passed.');

const communications=fs.readFileSync(new URL('../app/advisors/communications/page.tsx',import.meta.url),'utf8');
const reader=fs.readFileSync(new URL('../components/RecruitingEmailReader.tsx',import.meta.url),'utf8');
const api=fs.readFileSync(new URL('../app/api/advisors/communications/route.ts',import.meta.url),'utf8');
assert(communications.includes('scopedThreads.flatMap')&&communications.includes('aria-pressed={mode===item.mode}')&&communications.includes('aria-pressed={mode===tab.key}'));
assert(communications.includes('Manage Alerts')&&!communications.includes('ContextInfo')&&communications.includes('Recorded athlete and college coach conversations.'));
for(const copy of ['Gmail inbox sync paused','No unanswered coach email flagged','Sent through RLTNL','{thread.sentCount} sent','{thread.receivedCount} received'])assert(!communications.includes(copy), 'Redundant copy: '+copy);
assert(communications.includes('thread.needsAttention')&&communications.includes('current.suggestedNextAction'));
assert(communications.includes('View Journey')&&communications.includes('/advisors/tasks?')&&communications.includes('athlete:current.athleteId')&&communications.includes('embedded />'));
assert(communications.includes('window.setInterval(refresh, 60000)')&&communications.includes('setPlayers([]); setMessages([])')&&communications.includes('lg:overflow-y-auto'));
assert(reader.includes('embedded ? "mt-3 max-w-prose"')&&api.includes(".eq('advisor_user_id', user.id).eq('status', 'active')"));
console.log('Advisor communications workspace, scoped metric filters, concise recorded-email labeling and safe refresh checks passed.');

// Exercise the real manual-save and advisor GET paths together without writing
// test emails into production or requiring Google inbox authorization.
const athleteId='10000000-0000-4000-8000-000000000001';
const advisorId='10000000-0000-4000-8000-000000000002';
const unrelatedId='10000000-0000-4000-8000-000000000003';
const dbRows={
  athlete_advisor_assignments:[{athlete_user_id:athleteId,advisor_user_id:advisorId,status:'active'},{athlete_user_id:unrelatedId,advisor_user_id:advisorId,status:'revoked'}],
  profiles:[{id:athleteId,full_name:'Test Athlete'},{id:unrelatedId,full_name:'Unapproved Athlete'}],
  notification_preferences:[],
  college_coaches:[{id:'coach-1',college_id:'school-1',first_name:'Test',last_name:'Coach'}],
  colleges:[{id:'school-1',name:'Test University'}],
  interactions:[{id:'unapproved-email',athlete_user_id:unrelatedId,type:'Email Received',note:'Private',created_at:'2026-12-06T12:00:00Z'}],
  gmail_recruiting_messages:[],
  reminders:[],
};
let activeUser=athleteId;
const mockDb={
  auth:{getUser:async()=>({data:{user:{id:activeUser}},error:null})},
  from(table){
    let rows=dbRows[table], predicates=[], maximum=Infinity, orderField=null;
    const result=()=>({data:rows.filter(row=>predicates.every(fn=>fn(row))).sort((a,b)=>orderField?String(b[orderField]||'').localeCompare(String(a[orderField]||'')):0).slice(0,maximum),error:null});
    const q={
      select(){return q},
      eq(key,value){predicates.push(row=>row[key]===value);return q},
      in(key,values){predicates.push(row=>values.includes(row[key]));return q},
      order(key){orderField=key;return q},
      limit(n){maximum=n;return q},
      insert(payload){const row={...payload,id:'manual-'+table+'-'+dbRows[table].length,created_at:'2026-12-06T12:00:00Z'};dbRows[table].push(row);rows=[row];return q},
      async single(){return {data:result().data[0]||null,error:null}},
      async maybeSingle(){return q.single()},
      then(resolve,reject){return Promise.resolve(result()).then(resolve,reject)},
    };
    return q;
  },
};
function loadWithMocks(relativePath,modules){
  const code=fs.readFileSync(new URL(relativePath,import.meta.url),'utf8');
  const js=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const scope={exports:{},require(name){if(!(name in modules))throw Error('Unexpected dependency '+name);return modules[name]}};
  vm.runInNewContext(js,scope);return scope.exports;
}
const {saveManualInteraction}=loadWithMocks('../lib/save-manual-interaction.ts',{'@/lib/interaction-workspace':{possibleDuplicateEmail:()=>false}});
const logged=await saveManualInteraction(mockDb,{athlete_user_id:athleteId,actor_user_id:athleteId,college_id:'school-1',coach_id:'coach-1',type:'Email Received',initiated_by:'Coach',date:'2026-09-06',date_precision:'exact',date_year:2026,date_month:9,note:'Coach invited me to a campus visit.'},'2026-12-10',()=>{throw Error('Unexpected sent email duplicate check')});
assert.ok(logged.interaction.id);
assert.equal(dbRows.interactions[1].source,'manual');
assert.equal(logged.reminder.status,'open');
activeUser=advisorId;
const {GET}=loadWithMocks('../app/api/advisors/communications/route.ts',{
  'next/server':{NextResponse:{json:(data,options)=>({data,status:options?.status||200})}},
  '@/lib/supabase-server':{createClient:async()=>mockDb},
  '@/lib/recruiting-email-display':{safeAttachmentMetadata},
  '@/lib/advisor-communication-threads':context.exports,
});
const response=await GET();
assert.equal(response.status,200);
assert.equal(response.data.players.length,1,'Revoked assignment must not appear');
assert.equal(response.data.messages.length,1,'Manual email appears without Gmail; revoked athlete email excluded');
const manual= response.data.messages[0];
assert.equal(manual.id,logged.interaction.id);
assert.equal(manual.direction,'received');
assert.equal(manual.source,'manual');
assert.equal(manual.body,null,'Notes are not the original email body');
assert.equal(manual.summary,'Coach invited me to a campus visit.');
assert.equal(manual.gmailMessageId,null);
assert.equal(manual.timestamp,'2026-09-06','Use actual logged email date, not creation date');
const manualThreads=groupAdvisorCommunications(response.data.messages);
assert.equal(manualThreads.length,1);
assert.equal(manualThreads[0].receivedCount,1);
assert.equal(manualThreads[0].needsAttention,false,'Manual reminder is not an invented Gmail suggestion');
dbRows.athlete_advisor_assignments[0].status='revoked';
const revoked=await GET();
assert.equal(revoked.data.messages.length,0,'Revoked advisor access must remove email records');
assert.equal(revoked.data.players.length,0);
console.log('Manual incoming email save-to-Advisor-Communications regression passed without Gmail access.');

const {recordedEmailTimestamp,communicationInRange,communicationDateLabel,reliablyLater,journeyEmailMessages}=context.exports;
assert.equal(recordedEmailTimestamp({source:'manual',date:'2026-11-01',created_at:'2026-12-06T12:00:00Z'}),'2026-11-01');
assert.equal(recordedEmailTimestamp({source:'manual',date_precision:'month',date_year:2026,date_month:9}),'2026-09');
assert.equal(recordedEmailTimestamp({source:'manual',date_precision:'unknown',created_at:'2026-12-06T12:00:00Z'}),'');
assert.equal(communicationDateLabel('2026-11-01','America/Chicago'),'Nov 1, 2026');
assert.equal(communicationInRange('2026-09-06','30',Date.parse('2026-12-06T12:00:00Z')),false);
assert.equal(communicationInRange('2026-09','90'),false);
assert.equal(communicationInRange('','all'),true);
assert.equal(reliablyLater('2026-11-01T19:00:00Z','2026-11-01'),false);
const savedRow=dbRows.interactions.find(r=>r.id===logged.interaction.id);
const athleteEmails=journeyEmailMessages([{...savedRow,open_reminder_due:'2026-12-10',colleges:{id:'school-1',name:'Test University'},college_coaches:{id:'coach-1',first_name:'Test',last_name:'Coach'}},{id:'call',type:'Phone Call'}]);
assert.equal(athleteEmails.length,1);
assert.equal(athleteEmails[0].direction,'received');
assert.equal(athleteEmails[0].summary,'Coach invited me to a campus visit.');
assert.equal(athleteEmails[0].body,null);
assert.equal(athleteEmails[0].followUpDue,'2026-12-10');
const parentEmails=journeyEmailMessages([{...savedRow,college_name:'Test University',coach_first_name:'Test',coach_last_name:'Coach'}]);
assert.equal(parentEmails[0].timestamp,'2026-09-06');
assert.equal(parentEmails[0].schoolName,'Test University');
assert.equal(groupAdvisorCommunications(parentEmails)[0].receivedCount,1);
const athleteJourney=fs.readFileSync(new URL('../app/journey/page.tsx',import.meta.url),'utf8');
const parentJourney=fs.readFileSync(new URL('../app/parent/journey/page.tsx',import.meta.url),'utf8');
const workspace=fs.readFileSync(new URL('../components/CoachEmailsWorkspace.tsx',import.meta.url),'utf8');
const athleteEmailWorkspace=fs.readFileSync(new URL('../components/AthleteEmailWorkspace.tsx',import.meta.url),'utf8');
const athleteEmailPage=fs.readFileSync(new URL('../app/compose-email/page.tsx',import.meta.url),'utf8');
const athleteNav=fs.readFileSync(new URL('../components/AppShell.tsx',import.meta.url),'utf8');
const activityForm=fs.readFileSync(new URL('../app/activity/new/NewActivityForm.tsx',import.meta.url),'utf8');
assert(!athleteJourney.includes('CoachEmailsWorkspace')&&athleteJourney.includes('WorkspaceTabs<JourneyTab>')&&athleteJourney.includes('label:"Timeline"')&&athleteJourney.includes('label:"Milestones"')&&athleteJourney.includes('label:"By School"'),'Athlete Journey keeps history views separate from coach email workspace');
assert(athleteJourney.includes('JourneySearchControls')&&athleteJourney.includes('Log Interaction'));
assert(athleteEmailPage.includes('<AthleteEmailWorkspace/>'));
assert(athleteEmailWorkspace.includes('label="Email views"')&&athleteEmailWorkspace.includes('rows={rows} readOnly={previewReadOnly}')&&athleteEmailWorkspace.includes('inEmailWorkspace'));
assert(athleteEmailWorkspace.includes("hidden={tab!=='compose'}")&&athleteEmailWorkspace.includes('!previewReadOnly&&')&&athleteEmailWorkspace.includes('onBusyChange={setBusy}'));
assert(athleteEmailWorkspace.includes("fetch('/api/journey?'+qs.toString()")&&athleteEmailWorkspace.includes("qs.set('previewAthlete',previewAthlete)")&&athleteEmailWorkspace.includes("qs.set('emailHistory','1')"),'History request retains scoped preview and requests archive metadata');
assert(athleteNav.includes("['/compose-email','Recruiting Email',Mail]"));
assert(workspace.includes("!readOnly&&!inEmailWorkspace&&")&&workspace.includes("returnTo:'email-history'")&&workspace.includes('sm:grid-cols-[minmax(0,1fr)_180px]'));
assert(activityForm.includes('"/compose-email?tab=history"'));
assert(parentJourney.includes('rows={rows} readOnly={true}')&&parentJourney.includes("parentCan(ctx,'view_activity')")&&parentJourney.includes("rpc('get_parent_journey_details'"));
assert(workspace.includes('!readOnly&&')&&workspace.includes('journeyEmailMessages(rows)')&&workspace.includes('Log Coach Reply')&&workspace.includes('New Email'));
assert(!workspace.includes('.from(')&&!workspace.includes('fetch('));
console.log('Cross-role recorded coach email views and actual-date regression checks passed.');

assert(workspace.includes("preferredConversationMessage(current,inEmailWorkspace&&mode!=='archived'?mode:'all')"),'Athlete filtered conversations expand the latest matching email direction; archive uses the latest message');
const {preferredConversationMessage,isAcknowledgmentOnly}=context.exports;
const directionThread=groupAdvisorCommunications([
  msg('coach-first',{timestamp:'2026-10-10T10:00:00Z'}),
  msg('coach-latest',{timestamp:'2026-10-10T11:00:00Z',gmailMessageId:'second'}),
  msg('athlete-latest',{timestamp:'2026-10-10T12:00:00Z',gmailMessageId:'third',direction:'sent',actionRequired:false})
])[0];
assert.equal(preferredConversationMessage(directionThread,'received'),'coach-latest');
assert.equal(preferredConversationMessage(directionThread,'sent'),'athlete-latest');
assert.equal(preferredConversationMessage(directionThread,'all'),'athlete-latest');
assert.equal(directionThread.messages.length,3,'Never hide the rest of a conversation');
const ack=msg('ack',{body:'They went really good! Thanks for the update from you!\n\nTest Coach\n\nHead Softball Coach\nTest University\n785-833-4407 (Office)\n805-501-2702 (Cell)\nTest University Softball — https://example.edu/softball\n[image]',nextAction:'Confirm event details'});
assert.equal(isAcknowledgmentOnly(ack),true);
const athleteThread=groupAdvisorCommunications([ack],{ignoreAcknowledgments:true})[0];
assert.equal(athleteThread.needsAttention,false);
assert.equal(athleteThread.suggestedNextAction,null);
assert.equal(athleteThread.messages.length,1,'Keep acknowledged email in history');
for(const body of [
  'Thanks for the update! Can you send your schedule?',
  'Thanks for the update. Please send your schedule.',
  'Thanks for the update! We need to confirm your visit.',
  'Thanks for the update!\n\nTest Coach\nP.S. Please send your schedule.',
  'Thanks for the update. I have attached a flyer.'
]){
  const m=msg('request',{body});
  assert.equal(isAcknowledgmentOnly(m),false,body);
  assert.equal(groupAdvisorCommunications([m],{ignoreAcknowledgments:true})[0].needsAttention,true);
}
assert.equal(isAcknowledgmentOnly(msg('summary-only',{body:null,summary:'Thanks for the update!'})),false);
assert.equal(isAcknowledgmentOnly({...ack,actionDecision:'accepted'}),false);
assert.equal(isAcknowledgmentOnly({...ack,attachments:[{name:'flyer.pdf',inline:false}]}),false);
assert.equal(isAcknowledgmentOnly({...ack,body:'Thanks for the update!'}),true);
assert(workspace.includes("ignoreAcknowledgments:inEmailWorkspace")&&workspace.includes("t.needsAttention||t.messages.some(m=>!!due(m))"),'Preserve explicit reminders even when a suggested action is suppressed');
console.log('Athlete received-message selection and conservative acknowledgment follow-up checks passed.');


// Reproduce raw Outlook signature formatting, not the cleaned reader display.
const outlookAck=msg('outlook-ack',{body:'They went really good! Thanks for the update from you!\n\nTest Coach\n\nHead Softball Coach\nTest University\n785-833-4407 (Office)\n805-501-2702 (Cell)\nTU Softball<https://example.edu/sports/softball>\n\n[Image]\n________________________________',nextAction:'Confirm event details'});
assert.equal(isAcknowledgmentOnly(outlookAck),true,'Ignore raw Outlook link formatting and trailing separator');
assert.equal(groupAdvisorCommunications([outlookAck],{ignoreAcknowledgments:true})[0].needsAttention,false);
for(const tail of ['\nPlease confirm your visit.','\nP.S. Can you send your schedule?']){
  const m={...outlookAck,body:outlookAck.body+tail};
  assert.equal(isAcknowledgmentOnly(m),false,'Never discard substantive text after a separator');
  assert.equal(groupAdvisorCommunications([m],{ignoreAcknowledgments:true})[0].needsAttention,true);
}
console.log('Raw Outlook acknowledgment regression checks passed.');

const sharedWorkspaceTabs=fs.readFileSync(new URL('../components/WorkspaceTabs.tsx',import.meta.url),'utf8');
assert(athleteEmailWorkspace.includes("actions={tab==='history'&&!previewReadOnly?")&&athleteEmailWorkspace.includes("returnTo:'email-history'"),'Log Coach Reply belongs in the history tab header and is hidden in read-only preview');
assert(sharedWorkspaceTabs.includes('actions?:ReactNode')&&sharedWorkspaceTabs.includes('ml-auto shrink-0 my-1.5'),'Tab header actions align to the right outside the tablist');
assert(workspace.includes('!readOnly&&!inEmailWorkspace&&')&&workspace.includes('logHref(current.latest)'),'Remove redundant top action row but keep conversation-specific logging');

const archiveRoute=fs.readFileSync(new URL('../app/api/email-history/archive/route.ts',import.meta.url),'utf8');
const archiveJourney=fs.readFileSync(new URL('../app/api/journey/route.ts',import.meta.url),'utf8');
assert(workspace.includes("useState<Mode>(inEmailWorkspace?'sent':'all')"),'Athlete defaults to Sent; Parent remains All');
const athleteModes=workspace.slice(workspace.indexOf('=inEmailWorkspace?[{key:'),workspace.indexOf(']:[{key:'));
assert.deepEqual([...athleteModes.matchAll(/label:'([^']+)'/g)].map(m=>m[1]),['Sent','Received','Needs Follow Up','Archived','All']);
assert(workspace.includes("mode==='all'||(mode==='archived'?isArchived(t):!isArchived(t)"),'All includes archives and active filters exclude archived threads');
assert(workspace.includes('archiveSet.has(t.latest.id)'),'New activity reopens an archived conversation');
assert(workspace.includes("if(t.key==='archived')setRange('all')")&&workspace.includes("isArchived(current)?'Restore':'Archive'"));
assert(athleteEmailWorkspace.includes('onArchive={previewReadOnly?undefined:archiveConversation}')&&archiveRoute.includes("eq('athlete_user_id',user.id)")&&archiveRoute.includes('supabase.auth.getUser()'));
assert(archiveRoute.includes("from('email_history_archives').upsert")&&archiveRoute.includes("from('email_history_archives').delete")&&!archiveRoute.includes("from('interactions').delete")&&!archiveRoute.includes("from('interactions').update"));
assert(archiveJourney.includes("eq('athlete_user_id',athleteUserId).order('interaction_id')"));
console.log('Email History default, archive visibility, restore, reopening, ownership, and preserved activity source checks passed.');
