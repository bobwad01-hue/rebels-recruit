import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const home=read('app/dashboard/page.tsx'),shell=read('components/AppShell.tsx'),reminders=read('components/ReminderStickyBoard.tsx'),refresh=read('components/AthleteHomeRefresh.tsx'),rankings=read('components/HomeWhereWeStand.tsx'),alerts=read('components/CoachEmailAlerts.tsx');
assert.ok(home.includes('label="Open Next Steps"')&&home.includes('(openTaskCount.count??0)+(openReminderCount.count??0)')&&home.includes('["open","snoozed"]'));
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
