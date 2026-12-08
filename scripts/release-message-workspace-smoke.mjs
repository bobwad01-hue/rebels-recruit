import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');const ts=createRequire(import.meta.url)('typescript'),module={exports:{}};
vm.runInNewContext(ts.transpileModule(read('lib/message-workspace.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports});
const {latestConversationSummaries,visibleMessageConversations,messageDraftKey,conversationSearch}=module.exports;
const rows=[{id:'a',display_title:'Advisor',created_at:'2026-01-01'},{id:'b',display_title:'Family',created_at:'2026-01-02',archived_at:'2026-01-03'}];
const info=latestConversationSummaries([{conversation_id:'a',sender_user_id:'other',created_at:'2026-02-01',body:'Hello there',read_at:null},{conversation_id:'a',sender_user_id:'me',created_at:'2026-01-01',body:'Older',read_at:null}], 'me');
assert.equal(info.a.unread,1);assert.equal(info.a.preview,'Hello there');
assert.equal(visibleMessageConversations(rows,info,'inbox','hello')[0].id,'a');assert.equal(visibleMessageConversations(rows,info,'archived','')[0].id,'b');assert.equal(visibleMessageConversations(rows,info,'inbox','family').length,0);
assert(conversationSearch(['RLTNL Support'],'support'));assert.notEqual(messageDraftKey('a','private','1'),messageDraftKey('b','private','1'));assert.notEqual(messageDraftKey('a','private','1'),messageDraftKey('a','support','1'));
const page=read('app/messages/page.tsx'),support=read('components/usePlatformInbox.ts'),css=read('app/polish.css');
assert(page.includes("rpc('start_parent_conversation'")&&page.includes("rpc('start_advisor_conversation'"));assert(page.includes("resolveStaffOrganizationContext")&&page.includes("resolveAthleteDataUserId"));
assert(page.includes("!loading&&!parentPreview&&!!me")&&page.includes("if(!me||parentPreview||!online||archiveLock.current"));assert(page.includes('<StaffTaskCenter assignOpen={assignOpen} onAssignOpen={setAssignOpen}/>'));
assert(page.includes('aria-labelledby="new-message-title"')&&page.includes('rr-unified-inbox')&&page.includes('rr-inbox-back'));assert(css.includes('.rr-unified-inbox .rr-mobile-hidden{display:none}'));
assert(support.includes("if(!enabled||!current?.unread)return")&&support.includes("if(!enabled||!current||!draft.trim()"));assert(page.includes('requestId.current')&&page.includes('sendLock.current'));assert(page.includes("messageDraftKey(me.id,'private',id)"));assert(!page.includes('<PlatformMessages/>'));
console.log('Unified messaging workspace behavior and permission-preservation checks passed.');

const platformRoute=read('app/api/platform/messages/route.ts');
const migration=read('supabase/migrations/20261206030644_platform_message_recipient_delete.sql');
assert(platformRoute.includes("export async function DELETE(req:NextRequest)"));
assert(platformRoute.includes("if(!owner)q=q.eq('recipient_user_id',user.id).is('recipient_deleted_at',null)"));
assert(platformRoute.includes(".eq('id',b.thread_id).eq('recipient_user_id',user.id).select('id').maybeSingle()"));
assert(platformRoute.includes("if(owner)return fail('Support staff must retain the support record.',403)"));
assert(platformRoute.includes("can_delete:!owner&&t.recipient_user_id===user.id"));
assert(!platformRoute.includes(".delete()"));
assert(migration.includes("recipient_deleted_at = null")&&migration.includes("recipient_user_id <> new.sender_user_id"));
assert(migration.includes("security invoker")&&migration.includes("revoke execute"));
assert(page.includes("activeSupport?.can_delete&&!parentPreview")&&page.includes("window.confirm('Delete this RLTNL Support conversation"));
assert(support.includes("method:'DELETE'")&&support.includes("old.filter(t=>t.id!==id)"));
console.log('Support conversation deletion, inbox scoping and reply reopening checks passed.');

assert(page.includes('title="Messages"')&&!page.includes('Family Message Center')&&!page.includes('Conversations and support messages')&&!page.includes('Select a message from your inbox, or start a new conversation.'));assert(page.includes('Private conversations with your athlete.')&&page.includes('No conversations yet.')&&page.includes('Choose your athlete.'));assert(page.includes('This conversation will include all')&&page.includes('Preview mode is read-only.')&&page.includes('You’re offline. Your draft will stay on this device.'));console.log('Shared Messages copy and retained recipient, offline and preview warnings checks passed.');

const tasks=read('components/StaffTaskCenter.tsx'),legacyTasks=read('app/advisors/tasks/page.tsx');
assert(page.includes('WorkspaceTabs<Tab>')&&page.includes("label:'Next Steps'")&&page.includes('Filter recipients by team'));
assert(legacyTasks.includes("params.set('tab','tasks')")&&legacyTasks.includes("redirect('/messages?'"));
assert(tasks.includes('aria-labelledby="assign-next-step-title"')&&tasks.includes("from('advisor_tasks').insert(rows)")&&tasks.includes("from('advisor_player_groups')")&&tasks.includes("from('reminders')"));
assert(tasks.includes("['open','overdue','completed','all']")&&tasks.includes('Search Next Steps')&&tasks.includes("requestedStatus&&!requestedTitle")&&tasks.includes("if(requestedTitle)setTitle(requestedTitle)"));
assert(tasks.includes(".in('id',ids).in('athlete_user_id',[...allowed])")&&tasks.includes("om.preview")&&tasks.includes("filter(id=>players.some"));
console.log('Consolidated Next Steps workspace and legacy links smoke checks passed.');

assert(page.includes("className={`px-3 py-2 rounded-xl border text-sm font-bold ${mode===m?'bg-slate-900 text-white':'bg-white'}`}")&&tasks.includes("className={`px-3 py-2 rounded-xl border text-sm font-bold ${mode===m?'bg-slate-900 text-white':'bg-white'}`}"),'Message and Next Step recipient modes share navy selection styling');

const {messageRoleLabel,messageDateKey,messageListDate}=module.exports;
const emptyRows=[{id:'empty',created_at:'2026-03-01'},{id:'active',created_at:'2026-01-01'}];
assert.equal(visibleMessageConversations(emptyRows,{active:{latest:'2026-02-01',preview:'Hello',unread:0}},'inbox','')[0].id,'active');
assert.equal(messageRoleLabel('parent'),'Parent / Guardian');assert.equal(messageRoleLabel('advisor'),'Recruiting Advisor');assert.equal(messageRoleLabel('unknown'),'');
assert.equal(messageDateKey('invalid'),'');assert.equal(messageListDate('invalid'),'');
assert(page.includes("label:'Archived'")&&page.includes("'RLTNL Support'")&&page.includes("tab==='support'?[]:visibleMessageConversations")&&page.includes("tab==='support'&&!parentPreview"),'Separate inbox, archive and support tabs');
assert(page.includes("setTab('support');setSupportId(platformThread)")&&page.includes("qs.get('tab')==='tasks'"),'Support and staff task deep links preserved');
assert(page.includes("data-message-menu")&&page.includes("setArchived(selected,!selected.archived_at)")&&page.includes("messageDateKey(currentMessages[index-1].created_at)"),'Archive menu and date separators');
assert(page.includes('<AthleteAvatar')&&page.includes('participant_profiles:')&&page.includes('messageRoleLabel(person?.app_role)'),'Scoped profile avatar and account role presentation');
assert(page.includes('rr-inbox-has-unread')&&page.includes('btn btn-red rr-inbox-send'),'Unread and enabled send presentation');
console.log('Cross-role message tabs, active-first sorting, scoped profile presentation, and compact history checks passed.');

assert(page.includes("if(r==='athlete'){const [family,advisors]")&&page.includes("eq('athlete_user_id',user.id).eq('status','active')")&&page.includes('support_relationship'));
assert(page.includes('applySupportDraft(existing.id,targetIds)')&&page.includes('applySupportDraft(conversationId,targetIds)')&&page.includes('sessionStorage.removeItem(key)'));
assert(page.includes('targetIds.every(id=>contacts.some')&&page.includes("qs.get('fromSupport')!=='1'"),'Prepared drafts stay scoped to approved recipients');

const {incomingMessageIds}=module.exports;const groupRows=[{id:'m1',conversation_id:'g',sender_user_id:'sender',created_at:'2026-01-01',read_at:'2026-01-02',body:'Hello'}];assert.equal(latestConversationSummaries(groupRows,'a',new Set(['m1'])).g.unread,0);assert.equal(latestConversationSummaries(groupRows,'b',new Set()).g.unread,1);assert.equal(incomingMessageIds(groupRows,'sender').length,0);assert.deepEqual(Array.from(incomingMessageIds(groupRows,'a')),['m1']);assert(page.includes("rpc('read_recruiting_messages'")&&page.includes('new Event(refreshAlerts)')&&page.includes('conversationActor.current===me.id'));assert(!page.includes("from('advisor_messages').update({read_at"));assert(css.includes('box-shadow:inset 3px 0 #dc2626'));console.log('Recipient-specific group read receipts and scoped message alert clearing verified.');
