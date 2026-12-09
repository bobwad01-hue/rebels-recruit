import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const ts=createRequire(import.meta.url)('typescript');
function load(path,imports={}){const module={exports:{}};vm.runInNewContext(ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:id=>imports[id],Object});return module.exports}
const journey=load('lib/recruiting-journey.ts'),palette=load('lib/recruiting-stage-colors.ts',{'@/lib/recruiting-journey':journey});
const css=read('app/polish.css');
const tones=journey.RECRUITING_JOURNEY.map(s=>palette.journeyTone(s));
assert.equal(new Set(tones).size,8);
for(const tone of tones)assert(css.includes('.'+tone+'{'));
assert.equal(palette.journeyTone('Decision'),palette.journeyTone('Offer'));
assert.equal(palette.journeyTone('Recruiting Interest'),palette.journeyTone('Interested'));
assert.equal(palette.journeyTone('Target'),palette.journeyTone('Target School'));
assert.equal(palette.pipelineTone('offers'),palette.journeyTone('Offer'));
assert.equal(palette.pipelineTone('committed'),palette.journeyTone('Committed'));
assert.equal(palette.pipelineTone('visits'),palette.journeyTone('Visit/Camp'));
const connections=read('components/ConnectionsBoard.tsx'),ranking=read('components/TargetRanking.tsx');
assert(connections.includes('aria-expanded={open}')&&connections.includes('hidden={!open}'));
assert(connections.includes('Expand All')&&connections.includes('Collapse All'));
assert(connections.includes('<TargetRanking modal fallbackColleges={rankingColleges} onRanksChange={handleRanksChange}'));
assert(ranking.includes('dialogRef.current?.showModal()')&&ranking.includes('onDragStart=')&&ranking.includes('onDrop=')&&ranking.includes('Changes save automatically'));
for(const path of ['components/ConnectionsBoard.tsx','components/TargetRanking.tsx','components/HomeWhereWeStand.tsx','components/HomeTopTargets.tsx','components/AdvisorTargetRankings.tsx','components/StaffConnectionsBoard.tsx','components/CollegesCoachesBoard.tsx','app/colleges/[id]/page.tsx','app/game-plan/page.tsx','app/organization/OrganizationCommandCenter.tsx'])assert(read(path).includes('<RecruitingStagePill'),path+' must use shared stage colors');
assert(read('components/RebelsRecruitUI.tsx').includes('pipelineTone(stage)'));
assert(read('app/organization/recruiting-board/page.tsx').includes('pipelineTone(key)'));
console.log('Connections, ranking modal and shared recruiting stage palette checks passed.');

assert(connections.includes('View Coaches (')&&connections.includes('Hide Coaches'));
assert(connections.includes('Recruiting stage for ')&&connections.includes('row.archived_at||guided?<RecruitingStagePill'));
assert(!connections.includes('>Update Progress</span>'));
assert(connections.includes('aria-label="Division filters"')&&connections.includes('aria-label="Recruiting stage filters"')&&connections.includes('rr-stage-filter'));
assert.match(connections,/<h2 className="text-xl font-black">[^\n]+<TargetRanking modal[^\n]+<span className="whitespace-nowrap">Sort by<\/span>[^\n]+My Ranking/);
assert(ranking.includes('Rank Your Schools')&&ranking.includes('modal||rankView')&&ranking.includes('!modal&&ordered.length>3'));
assert(ranking.includes('Drag your schools into your preferred order, or use the arrows.'));
assert(connections.includes('View School<ArrowUpRight'));
console.log('Connections final layout polish checks passed.');

const parentConnections=read('app/parent/connections/page.tsx'),staffConnections=read('components/StaffConnectionsBoard.tsx');
const parentCompact=read('components/ParentConnectionsList.tsx');
assert(parentConnections.includes('<ParentConnectionsList')&&parentCompact.includes('<RecruitingStagePill')&&parentCompact.includes('aria-expanded={open}')&&parentCompact.includes('hidden={!open}'));
assert(!['.insert(','.update(','.delete(','.upsert(','Email Coach','Stop Pursuing'].some(term=>parentCompact.includes(term)));
assert(staffConnections.includes('<ConnectionsBoard')&&staffConnections.includes('readOnly embedded')&&staffConnections.includes('connectionCardClass'));
assert(connections.includes('if(readOnly)return;const previous')&&connections.includes('if(readOnly||!pending)return;')&&connections.includes('if(readOnly||busy)return;')&&connections.includes('if(readOnly||!lastConnected||busy)return;'));
assert(connections.includes('{!readOnly&&<div className={mode')&&connections.includes('{readOnly||row.archived_at||guided?<RecruitingStagePill'));
assert(connections.includes('{!readOnly&&<details')&&connections.includes('{!readOnly&&schoolId&&<ConnectionsReviewAction'));
assert(parentConnections.includes("parentCan(ctx,'view_connections')")&&staffConnections.includes("This athlete is not available in your current Advisor or Admin view."));
console.log('Shared Connections board, read-only controls, scoped staff selection and aggregate card styling checks passed.');

const page=read('app/connections/page.tsx'),school=read('app/colleges/[id]/page.tsx'),offers=read('app/offers/page.tsx'),review=read('components/ConnectionsReviewAction.tsx'),find=read('components/FindCoaches.tsx');
assert(page.includes("from('athlete_school_offers').select('id',{count:'exact',head:true}).eq('athlete_user_id',athleteId)")&&page.includes('!preview.active&&(hasOfferStage||(!offerCount.error&&(offerCount.count??0)>0))')&&page.includes('action={offerAction}')&&!page.includes('Open Compare Offers'));
assert(!page.includes('YOUR RECRUITING RELATIONSHIPS')&&page.includes('Manage your school and coach relationships.'));
assert(connections.includes('aria-label="Relationship history"')&&connections.includes('border-red-600 text-red-700')&&connections.includes('aria-pressed={mode===\'current\'}'));
assert(connections.includes('NCAA DI')&&connections.includes('NCAA DII')&&connections.includes('NCAA DIII')&&connections.includes('aria-label="Follow-through filters"'));
assert(ranking.includes('Manage Target Rankings</button>')&&review.includes('border-slate-300 bg-white text-slate-800')&&find.includes('!pl-11 !pr-10'));
assert(school.includes('ownOfferAccess')&&school.includes("role==='athlete'&&!viewingOther&&!staffMode")&&school.includes("ownOffer?.data?'View Offer Details'")&&school.includes("'Record Offer'")&&school.includes('#offer-editor'));
assert(offers.includes("revalidatePath('/connections')")&&offers.includes('for(const offer of offers)'));
console.log('Athlete Connections contextual offer access, first offer entry and UI consistency checks passed.');

assert(connections.includes('allowOfferPrompt=false')&&connections.includes("if(allowOfferPrompt&&stage==='Offer'&&!row.archived_at)")&&connections.includes('Maybe Later')&&connections.includes("'/offers?school='+encodeURIComponent(offerPrompt.id)"));
assert(page.includes('allowOfferPrompt={!preview.active}')&&page.includes("normalizeJourneyStage(r.status)==='Offer'"));
console.log('Offer-stage prompt is athlete-only, optional, and first offers remain accessible after dismissal.');

assert(page.includes('href="/offers" className="btn btn-gold ')&&read('app/globals.css').includes('.btn.btn-gold:not(:disabled):not([aria-disabled="true"]):hover'),'My Offers uses a dedicated gold action with a gold hover state');
