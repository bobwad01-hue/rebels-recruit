import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const home=read('app/dashboard/page.tsx'),shell=read('components/AppShell.tsx'),reminders=read('components/ReminderStickyBoard.tsx'),refresh=read('components/AthleteHomeRefresh.tsx'),rankings=read('components/HomeWhereWeStand.tsx'),alerts=read('components/CoachEmailAlerts.tsx');
assert.ok(!home.includes('<SnapshotMetric')&&!home.includes('label="Open Next Steps"'),'Home omits dashboard metrics');
assert.ok(home.includes('savedTasks')&&home.includes('openReminders')&&home.includes('["open","snoozed"]'));
assert.ok(home.includes('<AthleteHomeRefresh/>')&&refresh.includes('DATA_CHANGED_EVENT')&&refresh.includes('router.refresh()')&&reminders.includes('setItems(initial)'));
assert.ok(home.includes('290px')&&reminders.includes('Comic Sans MS')&&reminders.includes('draggable={editable}'));
assert.ok(home.includes('Your Recruiting Events')&&home.includes('No upcoming events planned')&&rankings.includes('<CollegeLogo'));
assert.ok(shell.includes('<NavLinks desktop/>')&&shell.includes('!desktop&&effectiveRole')&&shell.includes('athleteSetupComplete!==true'));
assert.ok(alerts.includes('Mark all coach emails reviewed')&&alerts.includes('/api/coach-emails/review')&&alerts.includes('Unread RLTNL messages'));
assert.ok(alerts.includes('GMAIL_INBOX_MONITORING_ENABLED'));
console.log('Athlete Home consistency, refresh, reminder styling, navigation and explicit coach email review contracts passed.');

// reminder_status enum: open, completed, snoozed. Overdue is a due-date condition, not a stored status.
assert.ok(home.includes('.in("status", ["open", "snoozed"])'));
assert.ok(!/\.in\("status",\s*\[[^\]]*"overdue"/.test(home),'Dashboard must not query an invalid reminder enum value');
assert.ok(home.includes('Reminders could not be loaded. Refresh to try again.'));

const workspace=read('components/AthleteHomeWorkspace.tsx');
assert.ok(workspace.includes("label:'My Schools'")&&workspace.includes("label:'Next Steps'")&&workspace.includes("label:'Upcoming Events'")&&workspace.includes("useState<Tab>('schools')"));
assert.ok(workspace.includes('<WorkspaceTabs')&&workspace.includes('visibleRecruitingMoves(moves,hidden)'));
assert.ok(home.indexOf('<HomeNextMove')<home.indexOf('<AthleteHomeWorkspace')&&home.indexOf('aria-label="Recruiting actions needing attention"')<home.indexOf('<AthleteHomeWorkspace')&&home.indexOf('id="my-reminders"')<home.indexOf('<AthleteHomeWorkspace'));
assert.ok(home.includes('hasOverdueTask')&&home.includes('urgentDeadline')&&home.includes('eventFollowups.length>0')&&home.includes('hasOverdueReminder'));
assert.ok(home.includes('!preview.active')&&home.includes('editable={!preview.active}')&&home.includes('preview={preview.active}'));
assert.ok(home.includes('openTaskCount.error&&"open Next Steps"')&&workspace.includes('Recommendations are temporarily unavailable'));
assert.ok(!home.includes('nextSteps={<section')&&!home.includes('Your Next Steps')&&!workspace.includes('nextSteps:ReactNode'),'Do not duplicate saved tasks or reminders in the Home tabs');
assert.ok(workspace.includes('Recommended Actions')&&workspace.includes('View Game Plan')&&workspace.includes("filter(m=>m.kind!=='task')"),'Next Steps tab shows additional recommended actions and links to Game Plan for saved tasks');
assert.ok(home.includes('<ReminderStickyBoard')&&home.includes('id="my-reminders"'),'Reminders remain separately accessible');
console.log('Athlete Home tabs, persistent priorities, reminders and urgent links checked.');

const nextMove=read('components/HomeNextMove.tsx');
assert.ok(home.includes('lg:grid-cols-[minmax(0,1fr)_minmax(252px,30%)]')&&home.indexOf('<HomeNextMove')<home.indexOf('<RecruitingHealthScore'),'Home priority and health share one responsive row');
assert.ok(home.includes('gap-x-6 gap-y-4')&&home.includes('290px'),'Home spacing tightens without changing reminder width');
assert.ok(nextMove.includes("m.kind==='offer_review'?'Confirm financial terms, school fit and decision timelines.':m.detail"),'Only offer-review display copy is shortened; other details remain intact');
assert.ok(rankings.includes('grid grid-cols-1 items-start gap-2 lg:grid-cols-2')&&rankings.includes('ml-auto inline-flex shrink-0 items-center gap-1.5"><RecruitingStagePill')&&rankings.includes('aria-expanded={open}'),'Compact school cards keep stage and expand chevron together and preserve expansion');
assert.ok(rankings.includes('targets.map(row=>')&&rankings.includes('Suggested next step')&&rankings.includes('View school relationship'),'Rank order and school details preserved');
console.log('Compact Home overview and school-card alignment checks passed.');

const healthScore=read('components/RecruitingHealthScore.tsx');
assert.ok(home.includes('health={intelligence.health} size="home"')&&healthScore.includes("if(size==='home')")&&healthScore.includes('text-[40px] font-black leading-none tabular-nums'),'Larger Home-specific health typography without changing shared sizes');
assert.ok(rankings.includes('href="/connections#rankings" className="btn shrink-0 max-w-full text-xs'),'Target Rankings remains an actionable outlined link to existing rankings');
console.log('Home health typography and rankings action checks passed.');

const urgentHome=home.slice(home.indexOf('{(hasOverdueTask||hasOverdueReminder||urgentDeadline)'),home.indexOf('<AthleteHomeWorkspace'));
assert.ok(urgentHome.includes('aria-label="Recruiting actions needing attention"')&&!urgentHome.includes('eventFollowups'),'Past event debriefs do not appear in the persistent Home banner');
assert.ok(home.slice(home.indexOf('events={<section')).includes('eventFollowups.length>0'),'Debrief link remains in Upcoming Events');
console.log('Home debrief banner removal and event-tab retention checks passed.');

const priorityRow=home.slice(home.indexOf('<section aria-label="Your recruiting priorities"'),home.indexOf('</section>',home.indexOf('<section aria-label="Your recruiting priorities"')));
assert.ok(!home.includes('RECRUITING OVERVIEW')&&!home.includes('stageCopy')&&!priorityRow.includes('className="card ')&&priorityRow.includes('<HomeNextMove')&&priorityRow.includes('<RecruitingHealthScore'),'Home priority and health cards stand alone without redundant heading or surrounding card');
assert.ok(priorityRow.includes('grid items-stretch gap-3')&&priorityRow.includes('lg:grid-cols-[minmax(0,1fr)_minmax(252px,30%)]'),'Standalone cards retain responsive alignment');
console.log('Standalone Home priority and health cards checked.');

const homeActionClass='className="btn shrink-0 max-w-full text-xs sm:!min-h-9 !px-3 !py-2"';
assert.ok(rankings.includes(homeActionClass+'>Manage Target Rankings')&&workspace.includes(homeActionClass+'>View Game Plan')&&home.includes(homeActionClass+'>View Events'),'All Home tabs use the same outlined secondary action');
assert.ok(workspace.includes('<ListChecks size={18} aria-hidden="true"/>Recommended Actions')&&home.includes('<CalendarDays size={18} aria-hidden="true"/>Your Recruiting Events')&&!home.includes('>RECRUITING EVENTS</div>'),'Home section headings have consistent icons without a redundant eyebrow');
assert.ok(reminders.includes('{!items.length&&<button')&&reminders.includes('>No reminders yet.</button>')&&!reminders.includes('Add one here or use Quick Add.'),'Empty reminder copy is concise and only shown for empty items');
assert.ok(home.includes('reminders.error?<div role="alert"')&&home.includes('<ReminderStickyBoard initial={reminders.data || []}'),'Reminder query failures remain distinct from an empty board');
console.log('Home tab heading, secondary actions and reminder empty state checks passed.');

// The Home-only performance gauge uses the existing score and rating, not a new calculation.
assert.ok(healthScore.includes('pathLength="100"')&&healthScore.includes("strokeDasharray={progress+' 100'}")&&healthScore.includes('Math.max(0,Math.min(100,score))'));
assert.ok(healthScore.includes('score>=85?')&&healthScore.includes('{health}')&&healthScore.includes('out of 100'));
assert.ok(priorityRow.includes('bg-white')&&priorityRow.includes('gap-3.5')&&healthScore.includes('h-[104px] w-[104px]')&&healthScore.includes('justify-center gap-4')&&healthScore.includes('Current status')&&priorityRow.includes('href={ph("/health")}')&&priorityRow.includes('View details'));
console.log('Home Recruiting Health performance gauge, score clamping, existing rating and details navigation checked.');
