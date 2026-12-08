import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const game=read('app/game-plan/page.tsx'),smart=read('components/SmartNextMoves.tsx'),relationship=read('lib/relationship-next-step.ts'),coach=read('app/coaches/[id]/page.tsx'),activity=read('app/activity/new/NewActivityForm.tsx'),strength=read('components/RelationshipStrengthCard.tsx');
assert(activity.includes('RLTNL does not read or import them.'),'Coach reply workflow must explain send-only limitations');
assert(game.includes('Log Coach Reply'),'Game Plan must offer manual coach reply logging');
assert(game.includes('Last recorded')||smart.includes('Last recorded activity'),'Follow-up timing must refer to recorded activity');
assert(smart.includes('Check Gmail for replies or other conversations before following up'),'Stale recommendation must be qualified');
assert(relationship.includes('Check Gmail for any unlogged replies'),'Coach follow-up must be qualified');
assert(coach.includes("const logCoachReply=log('Email Received','Email','Coach')"),'Coach log shortcut must prefill reply');
assert(coach.includes('href={logCoachReply}'),'Coach reply log shortcut must be visible');
assert(activity.includes('loggingCoachReply'),'Reply log must explain manual workflow');
assert(strength.includes('Gmail replies are not imported automatically'),'Strength score must explain its source');
assert(game.includes('const checks=useMemo'),'Readiness calculation should remain intact');
assert(game.includes('const goalProgress=useMemo'),'Monthly goal calculation should remain intact');
console.log('Send-only Game Plan and manual coach reply logging smoke passed.');

const plan=read('lib/recruiting-planning.ts'),home=read('app/dashboard/page.tsx'),loader=read('lib/load-own-recruiting-plan.ts'),route=read('app/api/recruiting-planning/route.ts');
assert(home.includes('await loadOwnRecruitingPlan()')&&route.includes('await loadOwnRecruitingPlan()')&&game.includes("fetch('/api/recruiting-planning'"),'Home and Game Plan must use the same authenticated plan loader');
assert(loader.includes('return loadRecruitingPlanFor(c,user.id,false)')&&!route.includes('searchParams'),'Plan endpoint must not accept arbitrary athlete IDs');
assert(smart.includes("kind:'offer_review'")&&smart.includes("kind:'offer_deadline'")&&smart.includes("last===null?'introduction':'stale'"));
assert(read('components/HomeNextMove.tsx').includes('visibleRecruitingMoves(moves,hidden)')&&game.includes('visibleRecruitingMoves(nextMoves,hiddenMoves)'));
assert(read('components/QuickAddMenu.tsx').includes('date:localCalendarDay(timezone)'));
assert(read('lib/quickfill.ts').includes("['Throws / Bats',sig.throwBat]")&&read('app/recruiting-quickfill/page.tsx').includes('quickFillGroups('));
assert(read('components/SchoolFitDetailsModal.tsx').includes('fitInfo.requested'));

await import('./release-recruiting-planning-behavior.mjs');

const focus=read('components/MonthlyFocus.tsx');
assert(game.includes('<WorkspaceTabs<GameTab>')&&game.includes("label:'Next Steps'")&&game.includes("label:'Monthly Goals'")&&game.includes("label:'School Playbooks'"),'Shared Game Plan tabs');
assert(game.includes("hash==='#monthly-goals'")&&game.includes("hash==='#school-playbooks'")&&game.includes('#next-moves'),'Legacy deep links remain valid');
assert(game.includes('action={uid?<Link href="/activity/new?type=Email%20Received&initiated=Coach"')&&!game.includes('Keep your coach conversations current'),'Manual coach reply in header');
assert(game.includes('editInDialog')&&focus.includes('dialog.showModal()')&&focus.includes('setDraft(goals.map(g=>({...g})))')&&focus.includes('await onSave?.(draft)'),'Selected goals and staged editing');
assert(game.includes('goals:nextGoals')&&focus.includes('draft.filter(x=>x.done).length>=3'),'Goal save and selection cap');
assert(game.includes('eventNeedsFollowup(e,e.rsvp')&&game.includes('href="/events?tab=past"'),'Event follow-up in Next Steps');
assert(game.includes("schoolView==='attention'&&(schoolActions.get(p.college_id)?.priority??0)>0")&&game.includes("schoolView==='top'")&&game.includes("schoolView==='offers'")&&game.includes("schoolView==='all'"),'Actionable playbook filters');
console.log('Athlete Game Plan tabs, staged goal editing, school filters and event follow-up checks passed.');

assert(game.includes('Event Readiness &amp; Follow-Through')&&game.includes('prepEvents.length>0&&')&&game.includes('eventFollowups.length>0&&'),'Single event section with conditional subsections');
assert(game.includes('contactCalendarAge(last,today)')&&game.includes('<CollegeLogo')&&game.includes('Days since school contact'),'School playbook visual and calendar date consistency');
assert(focus.includes('goalAction(g.title)')&&focus.includes('editInDialog&&!readOnly&&!disabled?goalAction'),'Goal actions restricted to editable athlete view');

const nextHeader=game.slice(game.indexOf('<section id="next-moves"'),game.indexOf('visibleMoves.slice(0,3)'));
assert(!nextHeader.includes('Manage personal reminders on Home')&&!nextHeader.includes('<ContextInfo')&&nextHeader.includes('Add My Own Task'),'Simplified Next Steps heading retains task creation');
assert(nextHeader.includes('(taskOpen||taskError)&&<div>'),'Do not reserve space for closed task editor');

assert(game.includes('md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]')&&game.includes("primary&&visibleMoves.length>=3?'md:row-span-2'")&&game.includes('visibleMoves.slice(0,3)'),'Primary recommendation spans the two stacked secondary cards on desktop, ordered on mobile');
assert(game.includes('offerGapMetrics(m.offerGaps,m.offerGapSchools)')&&game.includes('m.contactAge!==undefined')&&game.includes('m.replyDate')&&game.includes('eventPrepCount(eventPrep[eventId])')&&game.includes("m.kind==='task'&&m.why"),'Primary recommendation uses verified action-specific data');
assert(game.includes('nextMoveActionLabel(m)')&&!game.includes('>View Next Step'),'Recommendation actions use specific labels');
assert(game.includes('data-next-move-menu')&&game.includes("updateMove(m,'snooze',7)")&&game.includes("updateMove(m,'dismiss')")&&game.includes("void completeMove({...task,source:'advisor'})"),'Existing menu and task actions remain');

assert(game.includes('g.schools.map(s=>')&&game.includes('/offers?school=${encodeURIComponent(s.id)}')&&game.includes('{s.name}'),'Offer gap schools have direct offer editor links');
assert(read('components/OffersWorkspace.tsx').includes('begin(p.initialSchool)'),'Offer school deep link opens the existing editor');

const offerWorkspace=read('components/OffersWorkspace.tsx');
assert(offerWorkspace.includes("college_id:schoolId||''")&&offerWorkspace.includes("begin(p.initialSchool)")&&offerWorkspace.includes('p.tracked.find(s=>s.id===draft.college_id)'),'Deep-linked school stays preselected and drives the offer modal heading');
assert(offerWorkspace.includes('{draftSchool.name}')&&offerWorkspace.includes('id="offer-dialog-title"'),'Offer modal visibly identifies selected school in every entry mode');
