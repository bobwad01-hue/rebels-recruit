import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';

const require=createRequire(import.meta.url);
const ts=require('typescript');
const source=readFileSync(new URL('../lib/recruiting-intelligence.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const module={exports:{}};
vm.runInNewContext(js,{module,exports:module.exports,Date,Math,Set,Map,console});
const {buildRecruitingIntelligence,recruitingStage}=module.exports;
const score=(input={})=>buildRecruitingIntelligence(input);
const year=new Date().getFullYear()+(new Date().getMonth()>=6?1:0);
const category=(result,id)=>result.categories.find(c=>c.id===id);

for(const [offset,stage] of [[3,'early'],[2,'building'],[1,'active'],[0,'decision']]){
 assert.equal(recruitingStage(year+offset),stage);
 const result=score({healthProfile:{classYear:year+offset}});
 assert.equal(result.stage,stage);
 assert.equal(result.categories.reduce((n,c)=>n+c.max,0),100);
 assert.equal(result.categories.reduce((n,c)=>n+c.score,0),result.score);
 assert.ok(result.score>=0&&result.score<=100);
 for(const c of result.categories)assert.ok(c.score>=0&&c.score<=c.max);
}
const empty=score();
assert.equal(category(empty,'foundation').score,0);
assert.equal(category(empty,'schools').score,0);
assert.equal(category(empty,'relationships').score,0);
assert.equal(category(empty,'activity').score,0);
assert.equal(category(empty,'follow').score,Math.round(category(empty,'follow').max*.5));
const early=score({healthProfile:{classYear:year+3}});
assert.equal(category(early,'follow').score,category(early,'follow').max);
const complete=score({healthProfile:{profileComplete:true,fitComplete:true}});
assert.equal(category(complete,'foundation').score,category(complete,'foundation').max);
const done=score({tasks:[{id:'one',status:'completed'}]});
const overdue=score({tasks:[{id:'one',status:'completed'},{id:'two',status:'open',due_date:'2000-01-01'}]});
assert.ok(category(overdue,'follow').score<category(done,'follow').score);
assert.equal(overdue.overdueNextMoves,1);
assert.ok(overdue.signals.some(s=>s.id==='overdue-two'));
const offerStage=score({colleges:[{college_id:'a',status:'Decision'}]});
assert.ok(offerStage.score>=90,'A recorded Offer stage must materially improve Recruiting Health');
assert.equal(offerStage.categories.reduce((n,c)=>n+c.score,0),offerStage.score);
const twoOffers=score({colleges:[{college_id:'a',status:'Decision'},{college_id:'b',status:'Offer'}]});
assert.ok(twoOffers.score>offerStage.score,'Multiple offers should increase outcome credit');
for(const [count,expected] of [[1,90],[2,92],[3,94],[4,96],[5,98],[6,99],[7,99]]) {
 const offers=Array.from({length:count},(_,i)=>({college_id:'offer-'+i,status:'considering'}));
 assert.equal(score({offers}).score,expected,`${count} offers must score ${expected}`);
}
assert.equal(score({colleges:[{college_id:'committed',status:'Committed'}]}).score,100,'Commitment must score 100');
const explicitOffer=score({offers:[{college_id:'c',status:'considering'}]});
assert.ok(explicitOffer.score>=90,'A recorded scholarship offer must earn outcome credit');
const withdrawn=score({offers:[{college_id:'d',status:'withdrawn'}]});
assert.ok(withdrawn.score<90,'Withdrawn offers must not earn outcome credit');
const gamePlan=readFileSync(new URL('../app/game-plan/page.tsx',import.meta.url),'utf8');
assert.ok(gamePlan.includes('checks.filter(x=>x.ok).length/checks.length*100'));
const quickFill=readFileSync(new URL('../app/recruiting-quickfill/page.tsx',import.meta.url),'utf8');
assert.ok(quickFill.includes('does not fill or submit external college forms') || quickFill.includes('does not automatically fill or submit college forms'), 'QuickFill must clearly state that external forms are not submitted automatically');

// Cross-view guard: athlete Health and organization Recruiting Board must share
// the same scoring engine and core athlete profile completion signals.
const athleteHealth=readFileSync(new URL('../app/health/page.tsx',import.meta.url),'utf8');
const organizationBoard=readFileSync(new URL('../app/organization/recruiting-board/page.tsx',import.meta.url),'utf8');
for(const [view,code] of [['Athlete Health',athleteHealth],['Organization Recruiting Board',organizationBoard]]){
 assert.ok(code.includes('buildRecruitingIntelligence({'),view+' must use the shared scoring engine');
 assert.ok(code.includes('classYear:'),view+' must pass class year');
 assert.ok(code.includes('profileComplete:'),view+' must pass profile completion');
 assert.ok(code.includes('fitComplete:'),view+' must pass fit completion');
 assert.ok(code.includes('interactions:'),view+' must pass recruiting interactions');
 assert.ok(code.includes('tasks:'),view+' must pass next steps');
}

const board=readFileSync(new URL('../app/organization/recruiting-board/page.tsx',import.meta.url),'utf8');
assert.ok(board.includes('offers:athleteOffers'),'Recruiting HQ must pass offer records into shared scoring');
assert.ok(board.includes("offers?'offers':state.pipeline_stage"),'Offer outcomes must override stale organization pipeline stages');
assert.ok(board.includes("committed?'committed':offers?'offers'"),'Commitment must outrank offers on Recruiting HQ');
console.log('Recruiting Health scoring, cross-view source and QuickFill regression tests passed');

const {buildStaffAttention}=module.exports;
const aged=new Date(Date.now()-45*86400000).toISOString().slice(0,10);const school={id:'s',college_id:'s',status:'Researching'},coach={id:'c',coach_id:'c',college_id:'s',last_contact_date:aged};
const attention=buildStaffAttention({colleges:[school],coaches:[coach]});assert.equal(attention.cooling,1);assert.equal(attention.attentionType,'cooling');
const offerAttention=buildStaffAttention({colleges:[{...school,status:'Offer'}],coaches:[coach]});assert.equal(offerAttention.cooling,1);assert.equal(offerAttention.attentionType,'offer');assert.equal(offerAttention.reason,'Review offer details');
assert.equal(buildStaffAttention({colleges:[{...school,status:'Committed'}],coaches:[coach]}).attentionReasons.length,0);
assert.equal(buildStaffAttention({colleges:[{...school,status:'Offer'}],coaches:[coach],tasks:[{id:'t',status:'open',due_date:aged}]}).attentionType,'overdue');
for(const path of ['app/advisors/page.tsx','app/organization/recruiting-board/page.tsx'])assert.ok(/buildStaffAttention\((?:\{|input\))/.test(readFileSync(new URL('../'+path,import.meta.url),'utf8')));
assert.ok(board.includes('const needs=(r:any)=>r.attentionReasons.length>0'));
console.log('Shared staff attention, offer-stage guidance, commitment and overdue checks passed.');

const advisorDashboard=readFileSync(new URL('../app/advisors/page.tsx',import.meta.url),'utf8');assert.ok(advisorDashboard.includes('buildRecruitingIntelligence({...input')&&advisorDashboard.includes('health:rosterDetails.unavailable?null:intelligence.score')&&advisorDashboard.includes('<HealthRing score={p.health}')&&advisorDashboard.includes('<PipelinePill stage={p.pipeline}')&&advisorDashboard.includes('<AthleteAvatar name={p.name}')&&advisorDashboard.includes('View Recruiting HQ')&&advisorDashboard.includes('showAllPriorities?queue:queue.slice(0,6)')&&advisorDashboard.includes('buildStaffAttention(input)'));assert.ok(advisorDashboard.includes("c.rpc('my_team_admin_athlete_ids')")&&advisorDashboard.includes("loadRosterDetails(ids,me.organization_id)")&&!advisorDashboard.includes('Who needs you, why, and what to review next.'));console.log('Advisor Home shared recruiting metrics, priority queue and roster presentation checks passed.');

const rosterLayout=advisorDashboard.slice(advisorDashboard.indexOf('<section id="recruiting-roster"'),advisorDashboard.indexOf('function DashboardMetric'));assert.ok(rosterLayout.includes('<table className=')&&rosterLayout.includes('<thead')&&rosterLayout.includes('<tbody')&&rosterLayout.includes('scope="col"')&&rosterLayout.includes('>Stage</th>')&&rosterLayout.includes('>Last Contact</th>')&&rosterLayout.includes('overflow-x-auto')&&rosterLayout.includes('min-w-[640px]')&&rosterLayout.includes('tabular-nums'));assert.ok(!rosterLayout.includes('AttentionBadge')&&!rosterLayout.includes('p.reason')&&rosterLayout.includes('<PipelinePill stage={p.pipeline}')&&rosterLayout.includes('href={withPreview(`/players/${p.id}`)}')&&rosterLayout.includes('aria-pressed={rosterFilter===value}'));console.log('Advisor roster compact table, independent pipeline column, accessible headings and retained player navigation checks passed.');

const staffConnectionView=readFileSync(new URL('../components/StaffConnectionsBoard.tsx',import.meta.url),'utf8');const sharedConnectionView=readFileSync(new URL('../components/ConnectionsBoard.tsx',import.meta.url),'utf8');assert.ok(advisorDashboard.includes("p.attentionType==='offer'?withPreview(`/advisors/connections?player=${encodeURIComponent(p.id)}&stage=Offer`)"));assert.ok(staffConnectionView.includes("useState(params.get('player')||'all')")&&staffConnectionView.includes("useState(params.get('stage')||'all')")&&staffConnectionView.includes('initialFilter={stage==="all"?"all":normalizeJourneyStage(stage)}')&&staffConnectionView.includes('!ids.includes(requestedPlayer)')&&staffConnectionView.includes('readOnly embedded'));assert.ok(sharedConnectionView.includes('stage!==filter')&&sharedConnectionView.includes('normalizeJourneyStage(r.status)'));console.log('Advisor Review offers deep link to selected athlete Offer-stage Connections checks passed.');
