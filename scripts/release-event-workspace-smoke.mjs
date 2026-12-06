import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),ts=createRequire(import.meta.url)('typescript'),module={exports:{}};
vm.runInNewContext(ts.transpileModule(read('lib/event-workspace.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports});
const h=module.exports,local={id:'a',_source:'local',created_by_user_id:'me',date:'2026-12-06'},org={id:'google:a',_source:'org',prepEventId:'a',date:'2026-12-04'};
assert(h.eventSection(local,'2026-12-05',{},'me',{}).mine);assert(!h.eventSection(local,'2026-12-05',{a:'not_going'},'me',{}).mine);assert(!h.eventSection(local,'2026-12-05',{},'other',{}).mine);
assert(h.eventSection(org,'2026-12-05',{'google:a':'going'},'me',{}).past);assert.equal(h.eventStatus(org,{a:'going','google:a':'not_going'}),'not_going');
assert.equal(h.eventPrepCount({conversation_reviewed:true,video_ready:true,target_coach_ids:['c'],questions:['1','2','3'],personal_goal:'goal'}),5);assert.equal(h.eventFollowupState(null,[]),'debrief');assert.equal(h.eventFollowupState({follow_up_needed:true},[]),'followup');assert.equal(h.eventFollowupState({follow_up_needed:true},[{reminder_kind:'event_followup',status:'completed'}]),'complete');
assert.equal(h.matchEventSchool({name:'Rockhurst University Camp'},[{id:'r',name:'Rockhurst University'}]).id,'r');assert.equal(h.matchEventSchool({name:'Unknown camp'},[{id:'r',name:'Rockhurst University'}]),null);
assert(h.discoveryGroup({_college:{id:'r'},_source:'org'},new Set(['r']),{},null,120).includes('targets'));assert(h.discoveryGroup({_college:{id:'r'},_source:'org'},new Set(['r']),{},null,120).includes('organization'));
const p=read('app/events/page.tsx'),prep=read('app/events/[id]/prep/page.tsx'),rsvp=read('app/api/events/rsvp/route.ts');
assert(p.includes("useState<EventTab>('mine')")&&p.includes('Needs Follow-Up')&&p.includes('Event preparation'));assert(!p.includes('> Attended</span>'));assert(p.includes('data.prepEventIds')&&rsvp.includes('statuses,prepEventIds'));assert(prep.includes('onEmailSent={completeFollowUpAfterEmail}')&&prep.includes('addCalendarDays(today,1)'));assert(prep.includes('onConflict: "athlete_user_id,event_id"'));assert(read('components/OrganizationEventAttendance.tsx').includes('busy||previewReadOnly'));
console.log('Event workspace, RSVP state, preparation, follow-up and discovery checks passed.');

assert(read('app/game-plan/page.tsx').includes('href={`/events/${e.id}/prep`}'));assert(read('app/dashboard/page.tsx').includes('upcomingEventCards'));assert(prep.includes('debriefSaveLock.current'));
