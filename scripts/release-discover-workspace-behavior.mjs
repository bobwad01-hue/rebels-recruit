import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const ts=createRequire(import.meta.url)('typescript');
const source=readFileSync(new URL('../lib/discover-workspace.ts',import.meta.url),'utf8');
const module={exports:{}};
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,Set});
const {discoverView,normalizeCompareSelection,toggleCompareSelection,compareStorageKey}=module.exports;
const available=new Set(['a','b','c','d']);
const check=(actual,expected)=>assert.equal(JSON.stringify(actual),JSON.stringify(expected));
assert.equal(discoverView(''),'for-you');
assert.equal(discoverView('#all-schools'),'all-schools');
assert.equal(discoverView('#compare-schools'),'compare-schools');
assert.equal(discoverView('#compare-fit'),'compare-schools');
check(normalizeCompareSelection(['a','a','gone','b','c','d',2],available),['a','b','c']);
check(normalizeCompareSelection(null,available),[]);
check(toggleCompareSelection(['a','b'],'c',available),['a','b','c']);
check(toggleCompareSelection(['a','b','c'],'d',available),['a','b','c']);
check(toggleCompareSelection(['a','b','c'],'b',available),['a','c']);
check(toggleCompareSelection(['a'],'gone',available),['a']);
assert.notEqual(compareStorageKey('one'),compareStorageKey('two'));
console.log('Find Schools workspace navigation and comparison selection behavior passed.');

const {directoryPageSize,directoryOrder}=module.exports;
assert.equal(directoryPageSize('cards'),12);assert.equal(directoryPageSize('list'),25);
const schools=[{name:'B',fit:20,minutes:10},{name:'A',fit:90},{name:'C',fit:10,minutes:5}];
check([...schools].sort((a,b)=>directoryOrder(a,b,'name')).map(x=>x.name),['A','B','C']);
check([...schools].sort((a,b)=>directoryOrder(a,b,'fit')).map(x=>x.name),['A','B','C']);
check([...schools].sort((a,b)=>directoryOrder(a,b,'distance')).map(x=>x.name),['C','B','A']);
const fm={exports:{}};vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../lib/college-fit.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:fm,exports:fm.exports,Set});
const {evaluateCollegeFit,fitPresentation,fitRank}=fm.exports;
const result=evaluateCollegeFit({id:'a',division:'D2'},{divisions:['NCAA DII'],max_drive_minutes:360,top_priorities:['Academics','Cost','Campus life'],academic_interests:['Film'],max_annual_cost:35000,school_sizes:['Medium'],campus_experience:['Traditional residential campus']},{minutes:20},{known:new Set(),matches:{},pending:false});
assert.equal(result.percent,100);assert.equal(fitPresentation(result).label,'Limited Data');assert.ok(result.unavailable.includes('Cost / affordability'));assert.ok(result.evaluated<result.requested);
assert.ok(fitRank({...result,coverage:1})>fitRank(result));
const required=evaluateCollegeFit({id:'b',division:'D2'},{divisions:['NCAA DII'],max_drive_minutes:60,distance_importance:'Must-have'},{minutes:90},{known:new Set(),matches:{},pending:false});assert.ok(fitRank(required)<0);
console.log('Directory ordering, data coverage, and must-have distance behavior passed.');

// Enrichment is evaluated by the same engine in every role.
const enriched={id:'a',division:'D2',enrichment:{undergraduate_enrollment:2500,campus_setting:'Town',total_cost_in_state:30000,total_cost_out_of_state:32000,source_year:2023}};
const prefs={school_sizes:['Medium'],settings:['College town'],max_annual_cost:35000,cost_importance:'Must-have',top_priorities:['Cost']};
const emptyPrograms={known:new Set(),matches:{},pending:false};
const full=evaluateCollegeFit(enriched,prefs,undefined,emptyPrograms);
assert.equal(full.percent,100);assert.equal(full.evaluated,3);assert.equal(full.requested,3);
assert.match(full.factors.find(f=>f.key==='cost').detail,/2023–24, before aid/);
assert.equal(fm.exports.schoolSize(2499),'Small');assert.equal(fm.exports.schoolSize(2500),'Medium');assert.equal(fm.exports.schoolSize(9999),'Medium');assert.equal(fm.exports.schoolSize(10000),'Large');assert.equal(fm.exports.schoolSize(null),null);
const mixed=evaluateCollegeFit({...enriched,enrichment:{...enriched.enrichment,total_cost_out_of_state:50000}},prefs,undefined,emptyPrograms);
assert.ok(mixed.unavailable.includes('Cost / affordability'));assert.equal(mixed.evaluated,2);
const over=evaluateCollegeFit({...enriched,enrichment:{...enriched.enrichment,total_cost_in_state:40000,total_cost_out_of_state:50000}},prefs,undefined,emptyPrograms);
assert.equal(over.factors.find(f=>f.key==='cost').matched,false);assert.ok(fitRank(over)>=0,'Sticker price is not a must-have exclusion before aid');
const missing=evaluateCollegeFit({id:'a',enrichment:{undergraduate_enrollment:null,campus_setting:null,total_cost_in_state:20000,total_cost_out_of_state:20000}},prefs,undefined,emptyPrograms);
assert.equal(missing.evaluated,0);assert.equal(missing.requested,3);
for(const p of ['app/discover/page.tsx','app/parent/discover/page.tsx','app/advisors/discover/page.tsx','components/SchoolFitCompatibility.tsx']){const content=readFileSync(new URL('../'+p,import.meta.url),'utf8');assert.match(content,/undergraduate_enrollment,campus_setting,locale_code,total_cost_in_state,total_cost_out_of_state,source_year/);}
console.log('School Fit enrichment, size boundaries, missing evidence and historical cost behavior passed.');

for(const [percent,label] of [[100,'Strong Match'],[90,'Strong Match'],[89,'Good Match'],[75,'Good Match'],[74,'Moderate Match'],[50,'Moderate Match'],[49,'Low Match']])assert.equal(fitPresentation({...full,percent}).label,label);
assert.equal(fitPresentation({...full,coverage:0.49}).label,'Limited Data');
const {fitCardReasons,publishedCostFilter,matchesEnrichmentFilters}=fm.exports;
assert.match(fitCardReasons(full,['Cost','Campus life'])[0],/historical published cost before aid/);
assert.equal(fitCardReasons(full,['Cost','Campus life']).length,3);
assert.equal(publishedCostFilter(enriched,35000),'within');assert.equal(publishedCostFilter(enriched,20000),'above');assert.equal(publishedCostFilter(enriched,31000),'unknown');assert.equal(publishedCostFilter({id:'unknown'},35000),'unknown');
const filter={size:'Medium',setting:'Town',type:'All',cost:'35000'};assert.equal(matchesEnrichmentFilters(enriched,filter),true);assert.equal(matchesEnrichmentFilters(enriched,{...filter,size:'Small'}),false);assert.equal(matchesEnrichmentFilters(enriched,{...filter,cost:'20000'}),false);assert.equal(matchesEnrichmentFilters({id:'unknown'},{size:'All',setting:'All',type:'All',cost:'35000'}),true);
console.log('Match labels, priority reasons, enrichment filters and unknown-cost handling passed.');

assert.equal(fm.exports.fitMatchSummary(full),'Matches all 3 evaluated preferences.');assert.equal(fm.exports.fitMatchSummary({...full,matched:2,percent:80}),'80% weighted match across evaluated preferences.');assert.equal(fm.exports.fitMatchSummary({...full,coverage:0.2}),null);assert.ok(fitCardReasons(full,['Campus life']).includes('Matches your campus preferences'));

const {compareRecommendationFit}=fm.exports;
const quality=(percent,coverage=1,evaluated=8,extra={})=>({...full,percent,coverage,evaluated,matched:evaluated,pending:false,...extra});
const sampleRanks=[
 {id:'near-low',name:'Near Low',fitResult:quality(35),drive:{minutes:10}},
 {id:'far-strong',name:'Far Strong',fitResult:quality(95,.6,6),drive:{minutes:134}},
 {id:'limited',name:'Limited',fitResult:quality(100,.25,2),drive:{minutes:5}},
 {id:'moderate',name:'Moderate',fitResult:quality(70),drive:{minutes:20}},
 {id:'good',name:'Good',fitResult:quality(85),drive:{minutes:80}},
 {id:'strong-more-data',name:'Strong more data',fitResult:quality(95),drive:{minutes:150}},
 {id:'pending',name:'Pending',fitResult:quality(100,1,8,{pending:true})}
];
const compareQuality=(a,b)=>compareRecommendationFit(a.fitResult,b.fitResult);
check([...sampleRanks].sort(compareQuality).map(x=>x.id),['strong-more-data','far-strong','good','moderate','near-low','limited','pending']);
assert.ok(compareRecommendationFit(quality(90,.5),quality(89,1))<0,'Strong match precedes Good even when coverage differs');
assert.ok(compareRecommendationFit(quality(50),quality(100,.25,2))<0,'Known match precedes limited data');
assert.ok(compareRecommendationFit(quality(95,1),quality(95,.6))<0,'Evidence distinguishes otherwise equal matches');
const variedModule={exports:{}};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../lib/discovery-variety.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:variedModule,exports:variedModule.exports});
check(variedModule.exports.variedSchools(sampleRanks,3,compareQuality).map(x=>x.id),['strong-more-data','far-strong','good']);
const athleteDiscovery=readFileSync(new URL('../app/discover/page.tsx',import.meta.url),'utf8');
assert.equal((athleteDiscovery.match(/arr\.filter\(s=>!used\.has\(s\.id\)\)\.sort\(recommendationOrder\)\.slice\(0,12\)/g)||[]).length,2);
assert.equal((athleteDiscovery.match(/variedSchools\(differentPool\.filter\(s=>!used\.has\(s\.id\)\),12,\(a,b\)=>compareRecommendationFit\(a\.fitResult,b\.fitResult\)\)/g)||[]).length,2);
assert.ok(athleteDiscovery.includes('g.items.slice(0,expanded[g.key]?g.items.length:3)'),'Collapsed and expanded views use the same ranked list');
console.log('Recommendation groups rank visible match tiers first, then evidence, with variety only breaking quality ties.');

// Strong and Good must be visually distinguishable everywhere the shared presentation is used.
assert.equal(fitPresentation({...full,percent:90}).tone,'text-green-900');
assert.equal(fitPresentation({...full,percent:89}).tone,'text-emerald-700');
assert.equal(fitPresentation({...full,percent:74}).tone,'text-amber-700');
assert.equal(fitPresentation({...full,percent:49}).tone,'text-slate-600');
assert.equal(fitPresentation({...full,percent:100,coverage:.25}).tone,'text-slate-600');
console.log('Distinct Strong and Good match colors and unchanged remaining fit colors passed.');

const {fitLabelClass}=fm.exports;
assert.equal(fitLabelClass({...full,percent:90}),'text-green-900 inline-block rounded-md bg-green-100 px-1.5 py-0.5');
assert.equal(fitLabelClass({...full,percent:89}),'text-emerald-700');
assert.equal(fitLabelClass({...full,percent:74}),'text-amber-700');
assert.equal(fitLabelClass({...full,percent:100,coverage:.25}),'text-slate-600');
assert.equal(fitLabelClass({...full,percent:90},true),'text-green-900 bg-green-100 border-green-200');
assert.equal(fitLabelClass({...full,percent:89},true),'text-emerald-700 bg-slate-50 border-slate-200');
for(const path of ['app/discover/page.tsx','app/parent/discover/page.tsx','app/advisors/discover/page.tsx','components/SchoolFitDetailsModal.tsx','components/SchoolFitCompatibility.tsx','components/SchoolCompare.tsx']){
 assert.ok(readFileSync(new URL('../'+path,import.meta.url),'utf8').includes('fitLabelClass('),'Shared match emphasis: '+path);
}
console.log('Strong Match label highlight and consistent cross-role presentation passed.');
