import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const athlete = read('app/discover/page.tsx');
const parent = read('app/parent/discover/page.tsx');
const advisor = read('app/advisors/discover/page.tsx');
const compare = read('components/SchoolCompare.tsx');
const fitModal = read('components/SchoolFitDetailsModal.tsx');
const legacy = read('app/compare/page.tsx');
const fitEngine = read('lib/college-fit.ts');
const programHook = read('lib/use-college-fit-programs.ts');

assert.match(advisor,/athleteId\?'for-you':'search'/,'Advisor directory opens by default without an athlete; selected athletes open recommendations');
assert.match(advisor,/>School Directory<\/h2>/,'Advisor directory is clearly labeled');
assert.match(advisor,/<WorkspaceTabs/,'Advisor uses shared workspace tabs');
assert.match(advisor,/tab==='compare'&&<SchoolCompare selectedIds=\{selectedIds\} onSelectedChange=\{setSelectedIds\}/,'Advisor comparison retains selection across tabs');
assert.match(athlete,/activeView==='for-you'/,'Recommendations have a dedicated view');
assert.match(athlete,/activeView==='all-schools'/,'Directory has a dedicated view');
assert.match(athlete,/activeView==='compare-schools'/,'Comparison has a dedicated view');
assert.match(athlete,/selectedIds=\{compareIds\} onSelectedChange=\{setCompareIds\}/,'Comparison uses persistent athlete selection');
assert.match(athlete,/compareStorageKey\(userId\)/,'Selections must be stored by authenticated user');
assert.match(athlete,/discoverView\(window.location.hash\)/,'Legacy comparison links open the correct view');
assert.match(athlete,/mode="pill" hideEmpty/,'Empty reviews hidden on discovery cards');
assert.match(advisor,/tab==='search'&&<section/,'Advisor directory has a dedicated tab');
assert.match(advisor,/athleteId&&tab==='for-you'&&<div className="space-y-9 mt-7">\{groups.map/,'Recommendations render for selected athlete in personalized view');
assert.match(advisor,/selectedIds.includes\(s.id\)/,'Advisor cards reflect comparison selection');
assert.match(compare,/\[0,1,2\]\.map/, 'Exactly three comparison slots');
assert.match(compare,/current\.length<3/, 'Never select more than three schools');
assert.match(compare,/Hide similarities/, 'Comparison must support hiding similarities');
assert.match(compare,/suggestions\.map/, 'Recommended groups must be available as quick comparisons');
assert.match(compare,/schoolHref/, 'School links must preserve role context');
assert.match(compare,/\.from\('college_programs'\)/, 'Comparison uses populated reported academic programs');
assert.doesNotMatch(compare,/\.from\('college_majors'\)/, 'Comparison must not rely on the empty legacy college_majors table');
assert.match(compare,/Verified cost data isn’t available/, 'Missing costs are explained without a large notice');
assert.match(compare,/<Info size=\{17\}/, 'Comparison provides a clickable circled info icon');
assert.match(compare,/onShowFitInfo\(s.id,e.currentTarget\)/, 'Match icon opens details for its school');
assert.match(fitModal,/fitInfo\.factors\]\.sort/, 'Details show factors actually used in the match');
assert.match(athlete,/aria-haspopup="dialog"[\s\S]*?<Info size=\{14\}[\s\S]*?View Details/,'A visible info icon and View Details label open the modal');
assert.match(athlete,/btn btn-red rr-school-card-action/,'Add School uses compact action style');
assert.match(athlete,/btn rr-school-card-action/,'Pass uses compact action style');
assert.match(read('app/polish.css'),/\.btn\.rr-school-card-action\s*\{[^}]*width: auto;[^}]*min-height: 32px;/,'Compact actions are content-sized');
assert.match(read('app/polish.css'),/\.btn\.rr-school-card-action\{min-height:44px/,'Mobile action touch targets remain usable');
assert.match(fitModal,/<dialog ref=\{dialogRef\} aria-labelledby=\{titleId\} aria-modal="true"/,'Match details use a native accessible modal');
assert.match(fitModal,/dialog.showModal\(\)/,'Modal must open in top layer without affecting school grid height');
assert.match(fitModal,/onCancel=/,'Escape must close modal');
assert.match(fitModal,/trigger\?\.isConnected\)trigger.focus\(\)/,'Focus returns to the opening control');
assert.match(athlete,/<SchoolFitDetailsModal/,'Athlete cards and list share fit modal');
assert.match(compare,/<SchoolFitDetailsModal/,'Compare uses the same fit modal');
assert.doesNotMatch(athlete,/<details className=\{compact/,'Match details must not expand school cards');
assert.doesNotMatch(compare,/Fit percentages are based only on evaluated survey preferences/, 'No long methodology footer');
assert.doesNotMatch(athlete,/Match percentages use the College Fit Survey/, 'No long methodology paragraph');
assert.doesNotMatch(compare,/title=\{r.hint/, 'No hover list of excluded criteria');
assert.match(compare,/Related academic programs/, 'Comparison uses academic interests');
assert.match(compare,/label:'Climate'/, 'Comparison uses climate');
assert.doesNotMatch(compare,/label:'Distance preference'/, 'No redundant distance row');
assert.match(compare,/hasCostData/, 'Cost section only appears when verified data exists');
assert.match(compare,/hasReviews/, 'Review section only appears when reviews exist');
assert.match(compare,/Cost preferences aren’t included yet/, 'Unverified affordability is explicitly excluded');
assert.match(compare,/rows\.filter/, 'Comparison filters unavailable and duplicate rows');
assert.match(athlete,/fitById/, 'Directory and recommendations share fit engine');
assert.match(fitEngine,/academicSearchTerms/, 'Academic interests evaluated');
assert.match(fitEngine,/weather_preferences/, 'Climate preferences evaluated');
assert.match(fitEngine,/top_priorities/, 'Top priorities weighted');
assert.match(programHook,/\.range\(from,from\+999\)/, 'Program lookup paginated');
for(const page of [athlete,parent,advisor])assert.match(page,/useCollegeFitPrograms/, 'All roles use shared program lookup');
assert.match(compare,/rltnl-compare-school/, 'School cards can send selections to the comparison');
assert.doesNotMatch(athlete,/advised\.length>0\?'xl:grid/, 'Comparison should use full available desktop width');
assert.match(athlete,/aria-label="Support Team recommendations"/, 'Support Team recommendations remain accessible above the directory');
for(const [role,page] of [['athlete',athlete],['parent',parent],['advisor',advisor]]){
  assert.match(page,role==='athlete'?/toggleCompare\(s.id\)/:/Add to Compare/,role+' school cards can add to comparison');
}

assert.doesNotMatch(compare,/\.from\('athlete_colleges'\)/, 'Comparing must never alter athlete Connections');
assert.match(legacy,/redirect\('\/discover#compare-schools'\)/, 'Legacy compare route must use the canonical Find Schools comparison');
console.log('Find Schools directory, comparison and recommendation regression checks passed.');


assert.doesNotMatch(athlete,/<div className="mt-2">\{compareButton\(s\)\}/,'No separate full-width comparison row');
assert.match(read('app/polish.css'),/\.rr-school-card-compare\{min-height:32px/,'Compare matches compact desktop height');
assert.match(read('app/polish.css'),/\.rr-school-card-compare\{min-height:44px/,'Compare retains mobile touch target');

assert.match(parent,/\[tab,setTab\]=useState<'for-you'\|'search'\|'compare'>\('for-you'\)/,'Parent recommendations open by default');assert.match(parent,/tab==='search'&&<section/);assert.match(parent,/tab==='compare'&&<SchoolCompare selectedIds=\{selectedIds\} onSelectedChange=\{setSelectedIds\}/);assert.match(parent,/tab==='for-you'&&<div className="space-y-9 mt-7">/);assert.match(parent,/Add to Compare/);assert.match(parent,/Explore All Schools \(Directory\)/);

for(const [role,page] of [['parent',parent],['advisor',advisor]]){const card=page.slice(page.indexOf('const Card='),page.indexOf('</article>;',page.indexOf('const Card=')));assert.match(card,/flex flex-wrap items-center gap-1\.5 mt-auto pt-3/,`${role}: shared compact action row`);assert.match(card,/btn rr-school-card-action/);assert.match(card,/rr-school-card-compare inline-flex shrink-0/);assert.match(card,/<\/button><\/>(?:\})?<button type="button" aria-pressed=\{selectedIds.includes\(s.id\)\}/,`${role}: Compare follows Pass in the same action row`);assert.doesNotMatch(card,/mt-2 rounded-lg border border-slate-300 bg-white px-3 py-2/);assert.match(card,/disabled=\{!selectedIds.includes\(s.id\)&&selectedIds.length>=3\}/);assert.match(card,/aria-pressed=\{advice\[s.id\]==='consider'\}/);assert.match(card,/aria-pressed=\{advice\[s.id\]==='pass'\}/);}console.log('Parent and staff discovery cards share Athlete compact action layout and retain compare limits.');

assert.match(athlete,/<WorkspaceTabs<DiscoverView> sticky label="Find Schools views"/);
assert.match(athlete,/renderDirectoryTable\(confirmedDirectory\)/);
assert.match(athlete,/renderDirectoryTable\(unavailableDirectory\)/);
assert.match(athlete,/schoolActions\(s\)/);
assert.match(athlete,/Undo Pass/);
assert.match(athlete,/fitPresentation\(result\)/);
assert.match(athlete,/result.evaluated\} of \{result.requested\}/);
assert.match(compare,/fitPresentation\(r\)/);
assert.match(compare,/sectionOrder=\['overview','fit','academics','cost','softball','campus','location','recruiting','reviews'\]/);
assert.match(fitModal,/fitInfo.unavailable.join/);
assert.match(fitModal,/fitInfo.evaluated\} of \{fitInfo.requested\}/);
assert.match(athlete,/directoryPageSize\(view\)/);
assert.match(athlete,/saveAthleteSchoolTarget\(c/);
console.log('Athlete Find Schools evidence coverage, shared table actions, sticky tabs, sorting and comparison refinements passed.');

assert.match(athlete,/\.eq\('athlete_user_id',userId\)\.eq\('college_id',s.id\)\.eq\('decision','not_for_me'\)\.select\('college_id'\)/);

assert.match(read('components/SchoolFitCompatibility.tsx'),/evaluateCollegeFit\(/);
assert.match(read('components/SchoolFitCompatibility.tsx'),/locations:\[location\],athleteId/);
for(const page of [parent,advisor])assert.match(page,/fitPresentation\(fitById\[s.id\]\)/);
assert.match(compare,/Recorded recruiting stage/);
assert.match(athlete,/connectionStages=\{connectionStages\}/);

assert.match(athlete,/matchesEnrichmentFilters\(s,/);assert.match(athlete,/Cost unconfirmed or depends on residency/);assert.match(athlete,/fitCardReasons\(result,fit\?\.top_priorities\)/);assert.match(athlete,/initialsFallback/);assert.match(fitModal,/fitMatchSummary\(fitInfo\)/);assert.match(read('components/AthleteReviews.tsx'),/hideEmpty&&!total&&!open/);

assert.match(compare,/<thead className=\{"sticky top-0/);assert.match(compare,/xl:overflow-visible/);assert.match(athlete,/<SchoolCompare stickyBelowTabs/);assert.equal((compare.match(/label:'Division'/g)||[]).length,1);assert.equal((compare.match(/label:'Conference'/g)||[]).length,1);assert.equal((compare.match(/label:'Climate'/g)||[]).length,1);assert.doesNotMatch(compare,/College Fit match/);assert.ok(fitModal.indexOf('How this school fits')<fitModal.indexOf('Still to learn'));assert.match(read('components/RebelsRecruitUI.tsx'),/cropped-MNU-favicon-300x300\.png/);
console.log('Final School Fit copy, sticky comparison headers, section order and deduplication checked.');

 // Coverage is explanatory text, not a visual compatibility meter.
 for(const source of [athlete,parent,advisor,fitModal,compare,read('components/SchoolFitCompatibility.tsx')]){
   assert.doesNotMatch(source,/\.coverage\s*\*\s*100/, 'Do not render a preference coverage progress bar as a match indicator');
 }
 assert.match(athlete,/\{result.evaluated\} of \{result.requested\} preferences evaluated/);
 assert.match(fitModal,/\{fitInfo.evaluated\} of \{fitInfo.requested\} preferences evaluated/);
 console.log('School Fit coverage remains textual without misleading progress bars.');

const athleteDiscoveryHeading=read('app/discover/page.tsx');
assert(athleteDiscoveryHeading.includes('className="flex flex-wrap items-center gap-x-3 gap-y-1"><h2 className="text-xl font-black">{g.title}</h2>{g.items.length>3&&<button')&&athleteDiscoveryHeading.includes('aria-expanded={!!expanded[g.key]}')&&athleteDiscoveryHeading.includes('expanded[g.key]?"Show Less":"See All"'),'Athlete recommendation expansion sits beside its heading and retains toggle behavior');

// Staff discovery: team filters are roster-only, and the context controls follow the tabs.
assert.match(advisor,/loadAdvisorTeamScope\(c,user.id,scope.ids/);
assert.match(advisor,/filteredAthletes=athleteOptions.filter\(a=>matchesTeamFilter\(team,teamIdsFor\(a.id\)\)\)/);
assert.match(advisor,/if\(athleteId&&!matchesTeamFilter\(next,teamIdsFor\(athleteId\)\)\)\{chooseAthlete\('',next\)/);
assert.match(advisor,/if\(nextTeam!=='all'\)u.searchParams.set\('team',nextTeam\)/);
assert.ok(advisor.indexOf('<WorkspaceTabs')<advisor.indexOf('aria-label="Team"'));
assert.match(advisor,/aria-label="Team" className="input w-full sm:!w-\[190px\]/);
assert.match(advisor,/aria-label="Athlete" className="input w-full sm:!w-\[220px\]/);
assert.match(advisor,/filteredAthletes.map\(a=>/);
assert.ok(!advisor.slice(advisor.indexOf('const directory=useMemo'),advisor.indexOf('const adviceSchools=useMemo')).includes('teamIdsFor'),'Team selection must not filter the school directory');
console.log('Staff Find Schools compact team and athlete selectors, scope and directory independence checked.');
