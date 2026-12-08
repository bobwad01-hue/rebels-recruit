import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const migration=read('supabase/migrations/20261016180000_team_admin_automatic_athlete_access.sql');
const staffGuard=read('supabase/migrations/20261016200000_team_admin_staff_only_guard.sql');
const athlete=read('app/manage-access/page.tsx');
const current=read('supabase/migrations/20261205201625_team_admin_access_managed_by_team.sql');
const advisor=read('app/advisors/page.tsx');
const board=read('app/organization/recruiting-board/page.tsx');
const admin=read('components/TeamAdminPlayerAccess.tsx');
const roles=read('lib/access-role-grants.ts');
for(const key of ['athlete_team_admin_revocations','team_admin_can_access_athlete','my_team_admin_athlete_ids','can_access_athlete','can_edit_athlete','role = \'admin\' and staff.status = \'active\'']){
 assert(migration.includes(key),'Migration missing '+key);
}
assert(staffGuard.includes('select not exists (')&&!staffGuard.includes('select a = (select auth.uid())'),'Team Admin access must never include an athlete self-bypass');
assert(migration.includes('tm.team_id=t.id')||migration.includes('tm.team_id=t.id'),'Coverage must be tied to team membership');
assert(!athlete.includes('Team Admin Access')&&!athlete.includes('TeamAdminAccessActions')&&!athlete.includes('athlete_team_admin_revocations'),'Athlete Support Team must not expose Team Admin controls');
assert(athlete.includes('<AdvisorAccessActions')&&athlete.includes('<FamilyAccessSection'),'Independent advisor and family access must remain manageable');
assert(current.includes('revoke insert, update, delete, truncate')&&current.includes('from public, anon, authenticated'),'Direct client revocations must be blocked');
assert(current.includes('drop policy if exists "athlete revokes team admin access"')&&current.includes('drop policy if exists "athlete restores team admin access"'),'Legacy mutation policies must be removed');
assert(!current.includes('denied.admin_user_id')&&!current.includes('select a = (select auth.uid())'),'Team access must not depend on athlete revocations or athlete self-access');
for(const check of ["staff.role = 'admin' and staff.status = 'active'","t.archived_at is null","athlete.user_id = a","staff_member.status = 'active'","m.status = 'active'","public.athlete_profiles"]) assert(current.includes(check),'Team scope guard missing: '+check);
assert(advisor.includes("c.rpc('my_team_admin_athlete_ids')"),'Team Admin dashboard must use scoped athlete resolver');
assert(board.includes("c.rpc('my_team_admin_athlete_ids')"),'Recruiting HQ must use scoped athlete resolver');
assert(admin.includes("c.rpc('my_team_admin_athlete_ids')"),'Team Admin player list must use scoped athlete resolver');
assert(roles.includes('role === "admin" ? "advisor" : role'),'Team Admin should get organization context without org-wide Admin privileges');
console.log('Team Admin automatic team-managed coverage and no athlete revocation source smoke tests passed.');

const access=read('app/advisors/access/page.tsx');
assert(access.includes('matchesAccessFilter')&&access.includes('statusRank')&&access.includes('Filter by team')&&access.includes('aria-label="Search players"'));
assert(access.includes('AthleteAvatar')&&access.includes('<table')&&access.includes('divide-y divide-slate-100')&&access.includes('request-access-title'));
assert(access.includes("c.rpc('request_advisor_access_by_email'")&&access.includes('status: "pending"')&&access.includes('.eq("status","pending")')&&access.includes('previewReadOnly || mutationLock.current'));
assert(access.includes('status==="revoked"?{label:"Inactive"')&&!access.includes('Why approval matters:')&&!access.includes('Players I Can Support'));
assert(access.includes('<TeamAdminPlayerAccess/>')&&access.includes('<OwnerAdminPlayerAccess/>'));
console.log('Advisor Player Access roster, filters and request modal source checks passed.');

assert(access.includes('w-full table-fixed min-w-[520px]')&&['md:w-[32%]','md:w-[22%]','md:w-[19%]','md:w-[27%]'].every(width=>access.includes(width)),'Player Access column widths must remain fixed across populated and empty status tabs');

assert(access.includes('w-[30%] pl-3 pr-4 sm:pr-5 py-3 text-left')&&access.includes('pl-3 pr-4 sm:pr-5 py-4 align-middle text-left whitespace-nowrap'),'Player Access action heading and links must share left alignment');

const supportFamily=read('app/manage-access/FamilyAccessSection.tsx');
const supportAdvisor=read('app/manage-access/AdvisorAccessActions.tsx');
assert(athlete.includes("eq('athlete_user_id',user.id)")&&athlete.includes('athleteCalendarContext(userId)'),'Support reads are scoped to the signed-in athlete');
assert(athlete.includes('Pending Requests')&&athlete.includes("connections.filter(r=>r.status==='pending')"),'Parent and advisor requests share one pending section');
assert(athlete.includes("r.status==='revoked'||r.status==='declined'")&&athlete.includes('not a complete activity log'),'History is based on recorded relationship states');
assert(athlete.includes('Private offer documents must be shared individually')&&athlete.includes('role permissions are not configurable'),'Fixed role and document privacy explanations remain explicit');
assert(supportFamily.includes("action:'family_status'")&&supportFamily.includes('window.confirm'),'Family changes reuse the existing endpoint and confirm destructive actions');
assert(supportAdvisor.includes(".eq('athlete_user_id',user.id).eq('status','active').select('id')")&&supportAdvisor.includes('window.confirm'),'Advisor revocation remains athlete scoped and verifies affected row');
assert(athlete.includes('<SupportWorkspace')&&athlete.includes('<MemberControls'),'Support Team uses shared tabs and member actions');
assert(!supportFamily.includes('permissions:')&&!supportAdvisor.includes('permissions:'),'No changes to granular permissions');
console.log('Support Team layout, role boundaries, connection history and revocation safeguards verified.');

const supportWorkspace=read('app/manage-access/SupportWorkspace.tsx'),memberControls=read('app/manage-access/MemberControls.tsx');
assert(supportWorkspace.includes('WorkspaceTabs<Tab>')&&supportWorkspace.includes('My Support Team')&&supportWorkspace.includes('Access & Privacy'));
assert(athlete.includes('sm:grid-cols-2 xl:grid-cols-3')&&memberControls.includes('showModal()')&&memberControls.includes('revoke'));
assert(memberControls.includes("'/messages?to='+encodeURIComponent(recipient)")&&memberControls.includes("rpc('start_advisor_conversation'")&&memberControls.includes("from('advisor_messages').insert")&&memberControls.includes('Message preview')&&memberControls.includes('Send Request')&&memberControls.includes('No private offer documents or amounts will be attached.'));
console.log('Support Team compact cards, tabs, access modal and scoped message request actions verified.');

const invitationMigration=read('supabase/migrations/20261208171939_athlete_support_invitations_and_family_messaging.sql'),inviteRoute=read('app/api/support-invitations/route.ts'),inviteUi=read('app/manage-access/SupportInvitations.tsx'),acceptUi=read('app/support-invitations/page.tsx');
assert(invitationMigration.includes('enable row level security')&&invitationMigration.includes('revoke all on public.support_invitations from anon,authenticated,public')&&invitationMigration.includes('revoke execute on function public.respond_support_invitation(uuid,uuid,text) from public,anon,authenticated'),'Invitation rows and acceptance are service-only');
assert(invitationMigration.includes('u.email_confirmed_at is not null')&&invitationMigration.includes('i.email<>actor_email')&&invitationMigration.includes('for update')&&invitationMigration.includes("i.status<>'pending'")&&invitationMigration.includes('i.expires_at<=now()'),'Acceptance requires a verified email, pending and nonexpired invitation');
assert(invitationMigration.includes("ur.role=case when i.relationship_type='advisor' then 'advisor' else 'parent' end")&&!invitationMigration.includes('insert into public.user_roles'),'Existing matching account role required; no role escalation');
assert(invitationMigration.includes("existing_status is distinct from 'active'")&&invitationMigration.includes('on conflict(athlete_user_id,parent_user_id) do nothing')&&invitationMigration.includes('on conflict(athlete_user_id,advisor_user_id) do nothing'),'Existing revoked relationships cannot be silently reactivated');
assert(invitationMigration.includes("pg.status='active'")&&invitationMigration.includes('pg.athlete_user_id=(select auth.uid())')&&invitationMigration.includes('pg.parent_user_id=(select auth.uid())'),'Active parent/guardian relationships can message both ways');
assert(inviteRoute.includes('user.email_confirmed_at')&&inviteRoute.includes("profile.app_role!=='athlete'")&&inviteRoute.includes(".eq('athlete_user_id',user.id).eq('status','pending')")&&inviteRoute.includes("actor:user.id"),'Sender ownership, session actor and recipient validation');
assert(inviteRoute.includes('count.count>=10')&&inviteRoute.includes("q.lt('last_sent_at'")&&inviteRoute.includes('notificationQueued'),'Invitation limits and notification status');
assert(inviteUi.includes('Share by Email')&&inviteUi.includes('Create Invitation')&&inviteUi.includes("act('resend',i.id)")&&inviteUi.includes("act('cancel',i.id)")&&acceptUi.includes("respond(i,'accept')")&&acceptUi.includes("respond(i,'decline')"),'Complete invite lifecycle controls');
assert(memberControls.includes('Request Recruiting Guidance')&&memberControls.includes('Request School Feedback')&&memberControls.includes('Request Offer Feedback')&&memberControls.includes('Request a Recruiting Check-In')&&memberControls.includes('not a confirmed calendar event'),'Support requests use editable message drafts, never imply confirmation');
console.log('Verified-email invitations, scoped acceptance, active family messaging, invitation limits and support request safeguards passed.');

const supportStyles=read('app/polish.css');
assert(athlete.includes('rr-support-member-card')&&memberControls.includes('data-action-menu className="rr-support-member-menu')&&supportStyles.includes('.rr-support-member-card{position:relative;isolation:isolate;z-index:0;overflow:visible}')&&supportStyles.includes('.rr-support-member-card:has(.rr-support-member-menu[open]){z-index:40}'),'Open member card paints above all closed member cards and uses shared menu dismissal');
assert(athlete.includes('rr-support-request-empty')&&inviteUi.includes('rr-support-request-empty')&&supportStyles.includes('.rr-support-request-empty{width:100%;max-width:24rem}'),'Compact request empty states without restricting populated card grids');
assert(memberControls.includes('className="rr-support-dialog')&&inviteUi.includes('className="rr-support-dialog')&&supportStyles.includes('dialog.rr-support-dialog[open]{position:fixed;inset:0;margin:auto;height:fit-content;max-height:calc(100dvh - 2rem);overflow-y:auto'),'Support dialogs centered with viewport height and scrolling safeguards');
console.log('Support Team menu layering, compact request empty states and centered dialogs verified.');

assert(memberControls.includes("router.push('/messages?conversation='")&&memberControls.includes('Intl.DateTimeFormat().resolvedOptions().timeZone')&&memberControls.includes('lock.current'));console.log('Support request sends the reviewed message and proposed local time before opening its exact conversation.');

assert(!memberControls.includes('type="datetime-local"')&&memberControls.includes('function CheckInDateTime')&&memberControls.includes('onDay(date);setExpanded(false)'));assert(memberControls.includes('createPortal(<dialog')&&memberControls.includes('document.body'));const sendRequestSource=memberControls.slice(memberControls.indexOf('async function proceed()'),memberControls.indexOf('const choices='));assert(sendRequestSource.includes('setSentConversation(String(conversationId))')&&!sendRequestSource.includes('router.push'));assert(memberControls.includes('Request sent')&&memberControls.includes('View Conversation')&&memberControls.includes('intent===\'checkin\'&&day&&!hour'));console.log('Check-in calendar stays in modal, requires an explicit Send Request, and offers navigation only after confirmed send.');
