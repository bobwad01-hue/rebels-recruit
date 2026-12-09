import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const home=read('app/advisors/page.tsx'),board=read('app/organization/recruiting-board/page.tsx'),intel=read('app/intelligence/page.tsx'),conn=read('components/StaffConnectionsBoard.tsx'),shell=read('components/AppShell.tsx');
assert(home.includes('if(unifiedAdvisor)return <RecruitingBoard/>'));
assert(board.includes('setAdvisorWorkspace(advisorOnly)')&&board.includes("!consolidated&&view==='warroom'")&&board.includes('label:"Big Board"')&&board.includes('label:"Next Steps"')&&board.includes('label:"Insights"'));
assert(board.includes('Assigned Athletes')&&board.includes('Overdue Next Steps')&&board.includes("!['offer','momentum'].includes")&&board.includes('Offer deadline approaching'));
assert(board.includes('limit={7}')&&board.includes('allowedAthleteIds={scopedIds}')&&board.includes('AdvisorWorkspaceContext.Provider'));
assert(board.includes("mineQuery.eq('organization_id',m.organization_id)")&&board.includes(".eq('advisor_user_id',user.id).eq('status','active')")&&board.includes("c.rpc('my_team_admin_athlete_ids')"));
assert(intel.includes('athleteIds=athleteIds.filter(id=>allowed.has(id))')&&intel.includes('Assign Next Step')&&intel.includes('Log activity')&&intel.includes('EmbeddedInsights'));
assert(conn.includes('setCompact(!adminView)')&&conn.includes('Relationship analysis')&&conn.includes('availablePlayers.filter')&&conn.includes('resolveStaffAthleteScope'));
const nav=shell.slice(shell.indexOf('const advisorNav='),shell.indexOf('const advisorOrgNav='));
assert(!nav.includes('Recruiting HQ')&&!nav.includes("'Insights'")&&nav.includes("'Reports'")&&nav.includes("'Home'")&&nav.includes("'Find Schools'"));
console.log('Advisor unified workspace, scoped views, attention classification, retained actions and navigation checks passed.');

const emails=read('app/advisors/communications/page.tsx'),access=read('app/advisors/access/page.tsx'),orgAccess=read('app/access-requests/page.tsx'),tasks=read('components/StaffTaskCenter.tsx');
assert(nav.includes("'Recruiting Emails'")&&nav.includes("'Access'")&&!nav.includes("'Player Access'"));
assert(emails.includes('>Recruiting Emails</h1>')&&emails.includes('Needs Follow-Through'));
assert(access.includes('aria-label="Access views"')&&orgAccess.includes('aria-label="Access views"'));
assert(board.includes('Athlete Top Targets')&&board.includes('AdvisorRowActions')&&board.includes('!advisorWorkspace&&!previewReadOnly&&managing')&&board.includes('<StaffTaskCenter')&&board.includes('Recruiting Activity &amp; Relationships')&&!board.includes('AdvisorExportDialog'));
assert(tasks.includes('pids=pids.filter(id=>permitted.has(id))')&&conn.includes('connectionTabs.slice(0,2)')&&conn.includes('relationshipMatch')&&conn.includes('Rank #'));
assert(intel.includes('groupedSchools')&&intel.includes('workspace?.section===\'next\'')&&intel.includes('Math.max(1,...Object.values(journeyCounts).map(Number))'));
console.log('Advisor QA: Recruiting Emails, consolidated access, scoped Next Steps, ranked school connections and export dialog verified.');

const reports=read('app/exports/page.tsx'),exporter=read('components/RecruitingIntelligenceExport.tsx');
assert(board.includes('min-w-[980px]')&&board.includes('76px_64px_64px')&&board.includes('>Class Year</SortHead>')&&board.includes('>Position</SortHead>')&&board.includes('{!advisorWorkspace&&!adminWorkspace&&<div className="text-center">Activity</div>}')&&board.includes('{!advisorWorkspace&&!adminWorkspace&&<div className="flex justify-center"><button type="button"'));
assert(reports.includes('resolveStaffAthleteScope(c,user.id,me')&&reports.includes('id={r.multi?"recruiting-intelligence":undefined}')&&reports.includes('allowedAthleteIds={accessibleIds}')&&reports.includes('role==="advisor"||role==="admin"&&!!reportOrgId'));
assert(exporter.includes('athleteOptions.filter(a=>allowedAthleteIds.includes(a.id))')&&exporter.includes('allowed.has(a.id)&& (!targetId||a.id===targetId)'));
assert(!shell.includes("'/insights','/intelligence','/exports'].includes(path)"));
console.log('Restored Advisor table, visible Reports navigation, and scoped intelligence report checks passed.');

assert(reports.indexOf('Report Filters</h2>')<reports.indexOf('id={r.multi?"recruiting-intelligence":undefined}')&&reports.indexOf('{visible.map((r)')<reports.indexOf('id={r.multi?"recruiting-intelligence":undefined}')&&reports.includes('<RecruitingIntelligenceExport endpoint=')&&reports.includes('reportCard key=')&&reports.includes('onPreview={(ss,download,description)'));
assert(exporter.includes('ChatGPT-ready export')&&exporter.includes('Report Filters above do not apply.')&&exporter.includes('Preview Report')&&exporter.includes('onPreview(sheets,save,'));
const reportIds=[...reports.slice(reports.indexOf('const REPORTS:'),reports.indexOf('const REPORT_DEPS:')).matchAll(/id: "([^"]+)"/g)].map(m=>m[1]);
assert.deepEqual(reportIds,['players','journey','coaches','communication','next_moves','events','archived','outcomes','workbook']);
assert(reports.includes('playerSummaryRows()')&&reports.includes('"Suggested Focus"')&&reports.includes('"Recorded Activity"')&&reports.includes('"Last Initiator"'));
assert(reports.includes('REPORTS.filter(r=>!r.multi&&(!r.ownerOnly||owner)).flatMap(r=>sheets(r.id))')&&reports.includes('snapshot ?? sheets(kind)'));
assert(exporter.includes("if(format!=='md')sheets.push")&&exporter.includes("if(format!=='csv')sheets.push"));
assert(conn.includes("advanced?'':'btn-red'")&&!conn.includes("schoolGroups.length+' schools':coachGroups.length+' coaches'"));
console.log('Advisor report collection, simplified Big Board and prominent relationship analysis checks passed.');

const adminNav=shell.slice(shell.indexOf('const leaderNav='),shell.indexOf('const teamAdminNav='));
assert.deepEqual([...adminNav.matchAll(/\['[^']+','([^']+)',/g)].map(m=>m[1]),['Home','Find Schools','Connections','Journey','Calendar','Messages','Reports','Access']);
assert(board.includes('!teamAdminMode&&!supportOrg&&m.role===\'admin\'')&&board.includes('label:"Teams"')&&board.includes('OrganizationOverview onTeam=')&&board.includes('matchesTeamFilter(workspaceTeam,r.teamIds)'));
const teams=read('app/organization/OrganizationCommandCenter.tsx'),setup=read('app/organization/setup/page.tsx'),history=read('app/organization/recruiting-history/page.tsx');
assert(teams.includes('Unassigned athletes')&&teams.includes('aria-sort=')&&teams.includes('Open Big Board for '));
assert(setup.includes('section==="requests"')&&setup.includes('section==="onboarding"')&&setup.includes('AccessReviewQueue')&&history.includes('Import Team History'));
const staffJourney=read('app/advisors/activity/page.tsx');
assert(!staffJourney.includes('Recruiting Emails')&&!staffJourney.includes('/advisors/communications'),'Admin and Advisor share the Timeline without an organization email tab');
assert(staffJourney.includes('<JourneySearchControls')&&staffJourney.includes('<ActivityNavigator')&&staffJourney.includes('resolveStaffAthleteScope(c,user.id'),'Shared staff Timeline and role scope remain intact');
assert(emails.includes('>Recruiting Emails</h1>')&&nav.includes("'/advisors/communications'"),'Advisor standalone Recruiting Emails remains available');
assert(reports.includes('/api/organization/recruiting-intelligence?organizationId='));
console.log('Organization Admin navigation, team board, management and scoped reporting checks passed.');

assert(board.includes("setShowFilters(true)")&&board.includes('id={adminWorkspace?"admin-board-filters":undefined}')&&board.includes('!adminWorkspace&&<div className="flex items-center justify-between gap-3 mb-2"'));
assert(board.includes('...(adminWorkspace?[]:[{value:"next" as const,label:"Next Steps"')&&board.includes("advisorWorkspace&&workspaceTab==='next'&&!previewReadOnly"));
assert(teams.includes('max-w-[1120px]')&&teams.includes('activeSchoolKeys.has')&&intel.includes('organizationSummary')&&intel.includes('Most Ranked Schools'));
console.log('Admin-only compact filters, organization oversight and active relationship scope checks passed.');
