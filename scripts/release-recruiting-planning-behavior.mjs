import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),ts=require('typescript');
function load(path,imports={}){const source=readFileSync(new URL('../'+path,import.meta.url),'utf8');const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;const module={exports:{}};vm.runInNewContext(js,{module,exports:module.exports,require:id=>imports[id]||{},Date,Intl,Math,Set,Map,console});return module.exports}
const plan=load('lib/recruiting-planning.ts');
const {planningOutcome,localCalendarDay,addCalendarDays,calendarMonth,visibleRecruitingMoves,goalsForStage}=plan;
const schools=[{id:'r1',college_id:'s1',status:'Decision',colleges:{id:'s1',name:'School A'}},{id:'r2',college_id:'s2',status:'Offer',colleges:{id:'s2',name:'School B'}}];
assert.equal(planningOutcome().stage,'explore');
assert.equal(planningOutcome([{college_id:'s',status:'Researching'}]).stage,'connect');
assert.equal(planningOutcome([{college_id:'s',status:'Engaged'}]).stage,'momentum');
assert.equal(planningOutcome(schools).offerCount,2);
assert.equal(planningOutcome(schools,[{college_id:'s1',status:'declined'}]).offerCount,1);
assert.equal(planningOutcome(schools,[{college_id:'s1',status:'accepted'}]).stage,'committed');
assert.equal(localCalendarDay('America/Chicago',new Date('2026-12-06T01:00:00Z')),'2026-12-05');
assert.equal(addCalendarDays('2026-12-31',1),'2027-01-01');
assert.equal(calendarMonth('2026-12-05').end,'2026-12-31');
assert.equal(visibleRecruitingMoves([{id:'x'},{id:'y'}],{x:{mode:'dismiss'}})[0].id,'y');
assert(goalsForStage('decide',['Old'],[{title:'Old',done:true}]).some(g=>g.title==='Old'&&g.done));
const {buildSmartNextMoves}=load('components/SmartNextMoves.tsx',{'@/lib/recruiting-planning':plan,'@/lib/offer-review':load('lib/offer-review.ts')});
const coach={id:'c',coach_id:'c',college_id:'s1',college_coaches:{id:'c',first_name:'Coach'},colleges:schools[0].colleges};
assert.equal(buildSmartNextMoves({colleges:schools,coaches:[coach]})[0].kind,'offer_review');
assert(!buildSmartNextMoves({colleges:schools,coaches:[coach]}).some(m=>m.kind==='introduction'));
const early=[{...schools[0],status:'Researching'}];
assert.equal(buildSmartNextMoves({colleges:early,coaches:[coach]})[0].kind,'introduction');
const due=localCalendarDay();
assert.equal(buildSmartNextMoves({colleges:schools,offers:[{college_id:'s1',status:'considering',decision_deadline:due}]})[0].kind,'offer_deadline');
console.log('Recruiting planning behavior tests passed.');

const monthly=plan.monthlyGoalProgress({today:'2026-12-06',colleges:[{created_at:'2026-12-01'}],interactions:[{coach_id:'old',college_id:'s1',type:'Email Sent',date:'2026-11-20'},{coach_id:'old',college_id:'s1',type:'Email Sent',date:'2026-12-02'},{coach_id:'new',college_id:'s2',type:'Email Sent',date:'2026-12-03'},{coach_id:'future',college_id:'s3',type:'Email Sent',date:'2026-12-07'}],events:[{rsvp:'going',date:'2027-01-01'},{rsvp:'going',date:'2026-12-20'}]});
assert.equal(monthly[plan.MONTHLY_GOAL_TITLES[0]].count,1);assert.equal(monthly[plan.MONTHLY_GOAL_TITLES[2]].count,1);assert.equal(monthly[plan.MONTHLY_GOAL_TITLES[3]].count,1);assert.equal(monthly[plan.MONTHLY_GOAL_TITLES[4]].count,1);assert(!monthly[plan.DECISION_GOALS[0]]);assert.equal(plan.isStageGoal('decide',plan.MONTHLY_GOAL_TITLES[2]),false);
console.log('Monthly recorded progress, new coach vs follow-up, month boundaries and preserved stage selections checks passed.');

const offerReview=load('lib/offer-review.ts');
const completeOffer={tuition_fees:25000,housing_meals:10000,other_costs:1000,academic_aid:5000,athletic_aid:10000,other_grants:0};
assert.equal(offerReview.offerTotals(completeOffer).net,21000);
assert.equal(offerReview.offerTotals({...completeOffer,other_grants:null}).net,null);
assert.equal(offerReview.offerTotals({}).total,null);
assert.equal(offerReview.offerTotals({...completeOffer,academic_aid:40000}).net,0);
assert.equal(offerReview.offerStageWithoutRecord([{college_id:'a',status:'Offer'},{college_id:'b',status:'Decision'},{college_id:'c',status:'Offer',archived_at:'x'}],[{college_id:'a'}])[0].college_id,'b');
const deadlineTest=offerReview.deadlineRows([{id:'missing',status:'considering'},{id:'past',status:'received',decision_deadline:'2026-12-01'},{id:'today',status:'considering',decision_deadline:'2026-12-06'},{id:'closed',status:'declined',decision_deadline:'2026-12-01'}],'2026-12-06');
assert.equal(deadlineTest.length,3);assert.equal(deadlineTest[0].deadlineStatus,'Past deadline');assert.equal(deadlineTest[1].deadlineStatus,'Due today');assert.equal(deadlineTest[2].deadlineStatus,'Not recorded');
console.log('Offer completeness, financial estimates, stage-only records and deadline ordering checks passed.');

const sample=offerReview.offerTotals({entry_method:'summary',annual_cost:60000,combined_aid:30000,student_loans:5500,work_study:2000,quoted_balance:22500,quote_basis:'financed'});assert.equal(sample.net,30000);assert.equal(sample.coverage,50);assert.equal(sample.afterResources,22500);assert.equal(sample.fourYear,120000);assert.equal(offerReview.offerTotals({entry_method:'quoted',quoted_balance:19000,quote_basis:'unknown'}).net,null);assert.equal(offerReview.offerTotals({entry_method:'quoted',quoted_balance:19000,quote_basis:'net'}).net,19000);assert.equal(offerReview.offerTotals({entry_method:'summary',annual_cost:0,combined_aid:0}).coverage,null);assert.equal(offerReview.offerTotals({entry_method:'summary',annual_cost:50000,combined_aid:null}).net,null);assert.equal(offerReview.offerTotals({entry_method:'itemized',annual_cost:52008,tuition_fees:40000,housing_meals:10000,other_costs:2000}).warnings.length,1);console.log('Flexible offer totals, coverage, financing exclusion and unknown amounts verified.');

assert.equal(offerReview.deadlineRows([{status:'considering',deadline_kind:'none'}],'2026-12-07')[0].deadlineStatus,'No fixed deadline');
const offerWorkspace=readFileSync(new URL('../components/OffersWorkspace.tsx',import.meta.url),'utf8'),offerRoute=readFileSync(new URL('../app/api/offers/extract/route.ts',import.meta.url),'utf8'),offerPage=readFileSync(new URL('../app/offers/page.tsx',import.meta.url),'utf8');
assert(offerWorkspace.includes('extracted&&!reviewed')&&offerWorkspace.includes('Upload Revised Offer')&&offerWorkspace.includes('existing?{...base,college_id:result.schoolId}')&&offerWorkspace.includes('offerImportChoices(revisionBase,imported)')&&offerWorkspace.includes('await readOfferDocument(file,setReadProgress)'));
assert(offerRoute.includes('status:410')&&!offerRoute.includes('api.openai.com')&&!offerWorkspace.includes('/api/offers/extract'));assert(offerPage.includes('documentOnly&&existing')&&offerPage.includes('ignoreDuplicates:documentOnly'));
assert(offerPage.includes("if(values.deadline_kind!=='fixed')values.decision_deadline=null"));
console.log('Offer import review, deadline clearing, private document and revision workflow source checks passed.');

const completeSummary={college_id:'s1',status:'considering',entry_method:'summary',annual_cost:50000,combined_aid:25000,deadline_kind:'none'};
const offerReviewMove=buildSmartNextMoves({colleges:schools,offers:[completeSummary]}).find(m=>m.kind==='offer_review');assert(offerReviewMove.detail.includes('1 offer-stage school without a recorded offer'));assert(!offerReviewMove.detail.includes('deadline'));
assert(buildSmartNextMoves({colleges:schools,offers:[{...completeSummary,combined_aid:null}]}).find(m=>m.kind==='offer_review').detail.includes('more financial details'));
console.log('Offer recommendations respect missing records, partial finances and explicitly absent deadlines.');

const legacyItemized={entry_method:'itemized',tuition_fees:44940,housing_meals:11848,other_costs:0,academic_aid:28000,athletic_aid:3000,other_grants:750};
const summarySwitch=offerReview.changeOfferEntryMethod(legacyItemized,'summary');
assert.equal(summarySwitch.annual_cost,56788);assert.equal(summarySwitch.combined_aid,31750);assert.equal(offerReview.offerTotals(summarySwitch).net,25038);
assert.equal(offerReview.changeOfferEntryMethod(summarySwitch,'itemized').tuition_fees,44940);
assert.equal(offerReview.changeOfferEntryMethod({...legacyItemized,other_costs:null},'summary').annual_cost,null);
assert.equal(offerReview.offerTotals(offerReview.changeOfferEntryMethod({entry_method:'quoted',quoted_balance:19000,quote_basis:'net'},'summary')).net,19000);
assert(offerReview.offerAcademicYears('2026-12-07','2020–21').includes('2020–21'));
assert(offerReview.sortOffersByRank({college_id:'b'},{college_id:'a'},{a:1,b:2})>0);
assert(offerWorkspace.includes('xl:grid-cols-2')&&offerWorkspace.includes('onDrop=')&&offerWorkspace.includes('Use Itemized Totals')&&offerWorkspace.includes('save={p.updateStatus}'));
console.log('Offer layout, entry mode preservation, academic year, rank sorting and upload controls checked.');

const backToDetailed=offerReview.changeOfferEntryMethod(summarySwitch,'itemized');
assert.equal(backToDetailed.annual_cost,null);assert.equal(backToDetailed.combined_aid,null);
assert.equal(offerReview.offerTotals(offerReview.editOfferAmount(backToDetailed,'tuition_fees',45940)).total,57788);
assert.equal(offerReview.offerTotals(offerReview.editOfferAmount({...legacyItemized,annual_cost:56788},'tuition_fees',45940)).total,57788);
assert.equal(offerReview.editOfferAmount({...legacyItemized,annual_cost:58000},'tuition_fees',45940).annual_cost,58000);
console.log('Matching totals recalculate on itemized edits; differing reported totals remain explicit.');

assert.equal(offerReview.formatOfferAmount(44940),'44,940');assert.equal(offerReview.formatOfferAmount(0),'0');assert.equal(offerReview.formatOfferAmount(null),'');
assert.equal(offerReview.parseOfferAmount('$44,940.25'),'44940.25');assert.equal(offerReview.parseOfferAmount(''),'');assert.equal(offerReview.parseOfferAmount('0'),'0');assert.equal(offerReview.parseOfferAmount('-1'),null);assert.equal(offerReview.parseOfferAmount('10000001'),null);
assert.equal(offerReview.shouldPromptOfferEntry('Visit/Camp','Offer',false,false),true);
assert.equal(offerReview.shouldPromptOfferEntry('Offer','Offer',false,false),false);
assert.equal(offerReview.shouldPromptOfferEntry('Interested','Offer',true,false),false);
assert.equal(offerReview.shouldPromptOfferEntry('Interested','Offer',false,true),false);
assert(offerWorkspace.includes('data-testid="missing-offers-grid"')&&offerWorkspace.includes('lg:grid-cols-2')&&offerWorkspace.includes('CollegeLogo')&&offerWorkspace.includes('uploadArea={<UploadArea')&&offerWorkspace.includes('sticky top-0'));
console.log('Offer entry formatting, optional first-offer prompt and compact layout checks passed.');

const adjusted=offerReview.offerTotals({entry_method:'summary',annual_cost:53000,combined_aid:30000,additional_annual_expenses:800,student_loans:5500,work_study:2000});assert.equal(adjusted.net,23000);assert.equal(adjusted.adjustedNet,23800);assert.equal(adjusted.adjustedFourYear,95200);assert.equal(adjusted.afterResources,15500);assert.equal(offerReview.offerTotals({annual_cost:53000,combined_aid:30000}).adjustedNet,null);assert.equal(offerReview.offerTotals({annual_cost:53000,combined_aid:30000,additional_annual_expenses:0}).adjustedNet,23000);assert.equal(offerReview.offerTotals({additional_annual_expenses:800}).adjustedNet,null);assert(offerPage.includes('additional_annual_expenses'));assert(offerWorkspace.includes('moneyInput("additional_annual_expenses")'));console.log('Optional additional annual expenses preserve reported costs and unknown values.');

const importedChoices=offerReview.offerImportChoices(legacyItemized,{combined_aid:31000,entry_method:'summary'});assert.equal(importedChoices.length,1);assert.equal(importedChoices[0].current,31750);assert.equal(offerReview.offerTotals(legacyItemized).aid,31750);assert.equal(offerReview.offerTotals(offerReview.applyOfferImportChoice(legacyItemized,'combined_aid',31000)).aid,31000);assert.equal(offerReview.offerComparisonWarnings([{cost_year:'2026–27'},{cost_year:'2028–29'}]).length,2);assert.equal(offerReview.offerComparisonWarnings([{cost_year:'2028–29',additional_annual_expenses:0},{cost_year:'2028–29',additional_annual_expenses:800}]).length,0);console.log('Revision choices and comparison warnings passed.');

const originalSelection={entry_method:'itemized',tuition_fees:44940,housing_meals:11848,other_costs:0,academic_aid:28000,athletic_aid:3000,other_grants:750,combined_aid:null};
assert.equal(offerReview.offerImportSelection(originalSelection,'combined_aid',31750,31000),'existing');
const importedSelection=offerReview.applyOfferImportChoice(originalSelection,'combined_aid',31000);
assert.equal(offerReview.offerImportSelection(importedSelection,'combined_aid',31750,31000),'imported');
assert.equal(offerReview.offerTotals(importedSelection).net,25788);
const restoredSelection=offerReview.keepOfferImportValue(importedSelection,originalSelection,'combined_aid');
assert.equal(restoredSelection.combined_aid,null);
assert.equal(offerReview.offerTotals(restoredSelection).aid,31750);
assert.equal(offerReview.offerTotals(restoredSelection).net,25038);
assert.equal(offerReview.offerImportSelection(restoredSelection,'combined_aid',31750,31000),'existing');
assert.equal(offerReview.offerImportSelection({...originalSelection,other_grants:500},'combined_aid',31750,31000),'edited');
assert.equal(offerReview.offerTotals(offerReview.keepOfferImportValue({...originalSelection,other_grants:500},originalSelection,'combined_aid')).aid,31750);
assert.equal(offerReview.offerImportSelection({},'offer_type',null,'written'),'existing');
assert.equal(offerReview.offerImportSelection({offer_type:'written'},'offer_type',null,'written'),'imported');
assert(offerWorkspace.includes("aria-pressed={selection==='existing'}")&&offerWorkspace.includes("aria-pressed={selection==='imported'}"));
console.log('Offer revision selections use effective totals, visibly reflect defaults, and restore original itemized values.');

const historyBase={...legacyItemized,id:'history-test',offer_type:null,renewal_terms:''};
const historyNew={...historyBase,offer_type:'written',renewal_terms:'Maintain eligibility'};
const historyRows=offerReview.offerHistoryRows(historyNew,[{id:'r1',offer_id:'history-test',snapshot:historyBase,recorded_at:'2026-12-08'}]);
assert.equal(historyRows[0].financial.length,0);assert.equal(historyRows[0].changes.length,2);
const financialHistory=offerReview.offerHistoryRows({...historyNew,combined_aid:33000},[{id:'r2',offer_id:'history-test',snapshot:historyNew,recorded_at:'2026-12-09'},{id:'r1',offer_id:'history-test',snapshot:historyBase,recorded_at:'2026-12-08'}]);
assert.equal(financialHistory[0].financial.find(x=>x.key==='aid').to,33000);assert.equal(financialHistory[1].financial.length,0);
const bulk=offerReview.applyNewOfferInformation(historyBase,historyBase,{combined_aid:31000,offer_type:'written',renewal_terms:'Maintain eligibility',student_loans:5500});
assert.equal(offerReview.offerTotals(bulk).aid,31750);assert.equal(bulk.offer_type,'written');assert.equal(bulk.renewal_terms,'Maintain eligibility');assert.equal(bulk.student_loans,5500);
assert.equal(offerReview.applyNewOfferInformation({...historyBase,offer_type:'verbal'},historyBase,{offer_type:'written'}).offer_type,'verbal');
console.log('Offer history diffs and safe bulk import passed.');

const comparisonFixtures=[
 {id:'kw',college_id:'kw',colleges:{name:'Kansas Wesleyan'},annual_cost:52108,combined_aid:24000,cost_year:'2026–27',offer_type:'estimate',student_loans:5500},
 {id:'ms',college_id:'ms',colleges:{name:'Morningside'},annual_cost:57595,combined_aid:33500,cost_year:'2028–29',offer_type:'estimate',additional_annual_expenses:800,student_loans:5500,work_study:2000},
 {id:'mid',college_id:'mid',colleges:{name:'Midland'},annual_cost:56788,combined_aid:31750,offer_type:'written'}];
assert.equal(comparisonFixtures.slice().sort((a,b)=>offerReview.sortOffersByRank(a,b,{mid:1,ms:2,kw:5})).map(o=>o.id).join(','),'mid,ms,kw');
assert.equal(offerReview.offerAffordability(comparisonFixtures[1],18000,0).gap,6895);
assert.equal(offerReview.offerAffordability(comparisonFixtures[1],18000,5500).gap,1395);
assert.equal(offerReview.offerAffordability(comparisonFixtures[2],18000,0).gap,7038);
assert.equal(offerReview.offerAffordability(comparisonFixtures[2],18000,0).expensesKnown,false);
assert.equal(offerReview.offerAffordability({},18000,0).gap,null);
assert.equal(offerReview.offerAffordability(comparisonFixtures[1],-1,0).gap,null);
assert.equal(offerReview.offerAffordability({...comparisonFixtures[1],additional_annual_expenses:0},30000,0).gap,0);
assert.equal(offerReview.offerTypeLabel('estimate'),'Financial Aid Estimate');
assert.equal(offerReview.offerStatusLabel('considering'),'Considering');
assert.equal(offerReview.offerSpecificConsiderations(comparisonFixtures).length,3);
assert(offerReview.offerSpecificConsiderations(comparisonFixtures)[0].detail.includes('Kansas Wesleyan: 2026–27'));
assert(offerReview.offerSpecificConsiderations(comparisonFixtures)[1].detail.includes('Midland'));

const comparisonSource=readFileSync(new URL('../components/OfferCompareGrid.tsx',import.meta.url),'utf8');
assert(!comparisonSource.includes('max-h-[65vh]'));assert(comparisonSource.includes('sticky left-0'));assert(comparisonSource.includes("showNotes?[row('My Notes'"));
console.log('Offer comparison ordering, labels, warnings and affordability scenarios passed.');

assert.equal(plan.contactCalendarAge('2026-11-07','2026-12-08'),31);
assert.equal(plan.contactCalendarAge('2026-11-01','2026-11-02'),1);
assert.equal(plan.contactCalendarAge('2026-12-09','2026-12-08'),null);
assert.equal(plan.contactCalendarAge(null,'2026-12-08'),null);
const stageInput={school:{college_id:'s1',status:'Offer'},offersAvailable:true,today:'2026-12-08',move:{kind:'stale',title:'Follow up',detail:'Old',href:'/coaches/c',action:'Review Coach',priority:75}};
assert.equal(plan.schoolPlaybookAction(stageInput).title,'Record your offer details');
assert.equal(plan.schoolPlaybookAction({...stageInput,offer:{status:'considering',deadline_kind:'none',netKnown:false}}).title,'Review scholarship and financial terms');
assert.equal(plan.schoolPlaybookAction({...stageInput,offer:{status:'considering',decision_deadline:'2026-12-09',netKnown:true}}).title,'Confirm decision deadline');
assert.equal(plan.schoolPlaybookAction({...stageInput,school:{college_id:'s1',status:'Interested'}}).title,'Discuss your recruiting timeline');
assert.equal(plan.schoolPlaybookAction({...stageInput,school:{college_id:'s1',status:'Committed'}}).priority,0);
assert.equal(plan.goalAction('Contact 4 new coaches').href,'/compose-email');
assert.equal(plan.goalAction('Review and compare scholarship offers').href,'/offers?view=compare');
console.log('Calendar-day contact age, stage-specific playbooks and monthly goal actions passed.');

assert.equal(plan.schoolPlaybookAction({...stageInput,committed:true}).priority,0,'Other schools should not prompt offer decisions after commitment');

const gapMove=buildSmartNextMoves({colleges:schools,offers:[{college_id:'s1',status:'considering'}]}).find(m=>m.kind==='offer_review');
assert.equal(gapMove.offerGaps.missing,1);assert.equal(gapMove.offerGaps.incomplete,1);assert.equal(gapMove.offerGaps.unknownDeadlines,1);
assert.equal(plan.offerGapMetrics(gapMove.offerGaps).length,3);
assert.equal(plan.offerGapMetrics({missing:0,incomplete:0,unknownDeadlines:0}).length,0);
assert.equal(plan.offerGapMetrics(undefined).length,0);
assert.equal(plan.nextMoveActionLabel(gapMove),'Review My Offers');
assert.equal(plan.nextMoveActionLabel({kind:'stale',action:'Review Coach Relationship',href:'/coaches/c'}),'Review Coach');
assert.equal(plan.nextMoveActionLabel({kind:'reply',action:'Review Email',href:'/coaches/c'}),'Review Email');
assert.equal(plan.nextMoveActionLabel({kind:'task',action:'Review Next Step',href:'/game-plan'}),'Mark Complete');
console.log('Adaptive recommendation metrics, specific action labels and unknown-data handling passed.');

assert.equal(plan.nextMoveActionLabel({kind:'event_followup',action:'Complete Event Debrief',href:'/events/e/prep'}),'Complete Debrief');

const namedGap=buildSmartNextMoves({colleges:schools,offers:[{college_id:'s1',status:'considering'}]}).find(m=>m.kind==='offer_review');
assert.equal(namedGap.offerGapSchools.missing.map(s=>s.id).join(','),'s2');
assert.equal(namedGap.offerGapSchools.missing[0].name,'School B');
assert.equal(namedGap.offerGapSchools.incomplete[0].id,'s1');
assert.equal(namedGap.offerGapSchools.unknownDeadlines[0].name,'School A');
assert(plan.offerGapMetrics(namedGap.offerGaps,namedGap.offerGapSchools).every(g=>g.value===g.schools.length));
const excludedGap=buildSmartNextMoves({colleges:[...schools,{id:'r3',college_id:'s3',status:'Offer',archived_at:'2026-01-01',colleges:{id:'s3',name:'Archived'}}],offers:[{college_id:'s1',status:'declined'},{college_id:'s2',status:'considering',deadline_kind:'none'}]}).find(m=>m.kind==='offer_review');
assert.equal(excludedGap.offerGapSchools.missing.length,0);
assert.equal(excludedGap.offerGapSchools.unknownDeadlines.length,0);
assert.equal(excludedGap.offerGapSchools.incomplete.map(s=>s.id).join(','),'s2');
const noOfferGap=buildSmartNextMoves({colleges:schools}).find(m=>m.kind==='offer_review');
assert.equal(noOfferGap.offerGapSchools.missing.map(s=>s.name).join(','),'School A,School B');
assert.equal(noOfferGap.offerGaps.missing,2);
console.log('Offer gap names match counters, exclude closed or archived offers, and honor explicitly absent deadlines.');
