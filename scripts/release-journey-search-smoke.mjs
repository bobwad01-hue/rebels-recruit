import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),ts=createRequire(import.meta.url)('typescript');
function load(p,imports={}){const module={exports:{}};vm.runInNewContext(ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:id=>imports[id],Intl,Date});return module.exports}
const h=load('lib/journey-search.ts',{'@/lib/interaction-dates':load('lib/interaction-dates.ts'),'@/lib/recruiting-planning':load('lib/recruiting-planning.ts')});
const row={id:'a',type:'Email Sent',colleges:{id:'s',name:'Midland University'},college_coaches:{id:'c',first_name:'Elizabeth',last_name:'Singleton'},email_subject:'Campus Visit',email_content:'Thank you for meeting me',source:'automatic',initiated_by:'Athlete',date:'2026-11-03'};
assert(h.journeySearch(row,'singleton thank you'));assert(h.journeySearch(row,'MIDLAND campus'));assert(!h.journeySearch(row,'other school'));assert(h.journeySearch({...row,note:'[Historical import key:privatekey]'},'privatekey')===false);
assert(h.journeyDateMatches({date_precision:'month',date_year:2026,date_month:11},{from:'2026-11-15',to:'2026-11-16'}));assert(!h.journeyDateMatches({date_precision:'unknown'},{from:'2026-11-15',to:''}));assert(h.journeyDateMatches({date_precision:'year',date_year:2026},{from:'2026-12-01',to:'2026-12-31'}));
const filter={query:'singleton',school:'s',coach:'c',kind:'communication',type:'Email Sent',source:'automatic',direction:'athlete',bounds:{from:'',to:''},sort:'newest'};assert.equal(h.filterJourney([row,{...row,id:'b',source:'manual'}],filter).length,1);
for(const p of ['app/journey/page.tsx','app/parent/journey/page.tsx']){const s=read(p);assert(s.includes('<JourneySearchControls')&&s.includes('filterJourney(normalized')&&s.includes('clearFilters'))}
assert(read('app/api/journey/route.ts').includes('.range(offset,offset+499)'));assert(read('app/journey/page.tsx').includes('!previewReadOnly&&!(i.type'));
console.log('Journey search, combined filters, date precision and preview checks passed.');

const direct={...row,id:'direct',colleges:{id:'m',name:'Morningside University'},date:'2026-10-01',email_content:'Thank you'};
const mention={...row,id:'mention',colleges:{id:'b',name:'Briar Cliff University'},date:'2026-11-01',email_content:'We will also visit Morningside on Thursday.'};
assert(h.journeySearch(mention,'morningside','all'));assert(!h.journeySearch(mention,'morningside','relationships'));assert(h.journeySearch(direct,'morningside','relationships'));assert(h.journeySearch(mention,'morningside','content'));assert(!h.journeySearch(mention,'morningside','subjects'));
assert.equal(h.journeyMatch(mention,'morningside').evidence[0].label,'Message content');assert.equal(h.journeyMatch(direct,'morningside').rank,3);
const scoped={...filter,query:'morningside',school:'',coach:'',type:'',source:'',direction:'',scope:'all'};
assert.equal(h.filterJourney([direct,mention],{...scoped,sort:'newest'})[0].id,'mention');assert.equal(h.filterJourney([direct,mention],{...scoped,sort:'relevance'})[0].id,'direct');assert.equal(h.filterJourney([direct,mention],{...scoped,scope:'relationships'}).length,1);
assert(h.journeyHighlight('I met at Morningside yesterday','morningside',true).some(p=>p.match&&p.text==='Morningside'));assert(h.journeyHighlight('Coach José','jose').some(p=>p.match&&p.text==='José'));assert(h.journeyHighlight('A very long intro '.repeat(40)+'Morningside'+' More text'.repeat(40),'morningside',true).some(p=>p.match&&p.text==='Morningside'));
for(const p of ['app/journey/page.tsx','app/parent/journey/page.tsx']){const s=read(p);assert(s.includes('scope={scope} onScope={setScope}')&&s.includes('<JourneyMatchEvidence')&&s.includes('Best matches first'))}
console.log('Scoped Journey search, direct match relevance and highlighted evidence checks passed.');

const advisorJourney=read('app/advisors/activity/page.tsx');assert(advisorJourney.includes('<JourneySearchControls')&&advisorJourney.includes('filterJourney(normalized')&&advisorJourney.includes('scope={scope} onScope={setScope}')&&advisorJourney.includes('<JourneyMatchEvidence')&&advisorJourney.includes('<JourneyEntryDetails')&&advisorJourney.includes('Best matches first')&&advisorJourney.includes('clearFilters'));assert(advisorJourney.includes(":'Journey'}")&&!advisorJourney.includes('What to look for:')&&read('components/AppShell.tsx').includes("['/advisors/activity','Journey',Activity]"));assert(advisorJourney.includes("resolveStaffAthleteScope(c,user.id")&&advisorJourney.includes(".in('athlete_user_id',ids)")&&advisorJourney.includes('allowedIds.has(String(r.athlete_user_id))'));assert(advisorJourney.includes('source,email_subject,email_type,email_content')&&advisorJourney.includes("player==='all'||i.athlete_user_id===player"));console.log('Staff Journey shared search, filters, role scope and navigation regression checks passed.');

const views=load('lib/journey-views.ts',{'@/lib/interaction-dates':load('lib/interaction-dates.ts')});
const school={id:'s',name:'School A'},base={colleges:school,college_id:'s'};
const history=[{...base,id:'a',type:'Email Sent',date:'2026-01-01'},{...base,id:'b',type:'Imported Email Received',date:'2026-01-02'},{...base,id:'c',type:'Email Sent',date:'2026-01-03',email_subject:'Scholarship offer and campus visit'},{...base,id:'d',type:'College Camp',date_precision:'month',date_year:2026,date_month:3}];
const milestones=views.deriveJourneyMilestones(history,[{...base,offer_type:'written',offer_date:null}],[{...base,id:'future',type:'Campus Visit',date:'2027-01-01'}],[{...base,status:'Committed'}],'2026-12-08');
assert.equal(milestones.filter(m=>m.kind==='offer').length,1);assert.equal(milestones.find(m=>m.kind==='offer').dateLabel,'Date unknown');
assert.equal(milestones.find(m=>m.kind==='camp').dateLabel,'March 2026');assert(!milestones.some(m=>m.kind==='visit'));
assert.equal(milestones.find(m=>m.kind==='commitment').dateLabel,'Date unknown');assert.equal(milestones.find(m=>m.kind==='response').row.id,'b');
assert.equal(views.journeyActivityStyle({type:'Email Sent',email_subject:'Offer'}),'outgoing');assert.equal(views.journeyActivityStyle({type:'Video Call'}),'call');
assert.equal(views.journeySchoolGroups(history,[{...base,status:'Offer'}])[0].count,4);
const athlete=read('app/journey/page.tsx'),route=read('app/api/journey/route.ts'),controls=read('components/JourneySearchControls.tsx');
assert(athlete.includes('WorkspaceTabs<JourneyTab>')&&athlete.includes('label:"Milestones"')&&athlete.includes('label:"By School"')&&athlete.includes('openSchool(g.school.id)'));
assert(controls.includes('if(compact)')&&controls.includes('More Filters')&&athlete.includes('advancedFilters='));
assert(route.includes("supabase.from('athlete_school_offers').select('college_id,offer_date,offer_type,status')")&&route.includes('athleteUserId===user.id?supabase')&&!route.includes('annual_cost'));
assert(read('components/JourneyEntryContent.tsx').includes('aria-label="Recorded email message"')&&read('components/JourneyEntryContent.tsx').includes('max-h-[22rem]'));
console.log('Journey tabs, evidence-based milestones, school grouping, compact filters and bounded message reader passed.');

const estimateOnly=views.deriveJourneyMilestones([], [{...base,offer_type:'estimate',offer_date:'2026-01-01'}],[],[],'2026-12-08');
assert.equal(estimateOnly[0].kind,'estimate');assert(!estimateOnly.some(m=>m.kind==='offer'));
const duplicate=views.deriveJourneyMilestones([{...base,id:'offer-first',type:'Offer Received',date:'2026-01-01'}],[{...base,offer_type:'written',offer_date:'2026-02-01'}],[],[],'2026-12-08');
assert.equal(duplicate.length,1);assert.equal(duplicate[0].dateLabel,'January 1, 2026');
assert.equal(views.deriveJourneyMilestones([],[],[{...base,id:'visit',type:'Campus Visit',date:'2026-01-01'}],[],'2026-12-08')[0].source,'Saved event debrief');
assert(!views.deriveJourneyMilestones([{...base,type:'Campus Visit',date:'2027-01-01'}],[],[],[],'2026-12-08').length);

const importedCamp={...base,id:'historical-camp',type:'Imported Other',note:'Prospect Camp attended in November 2025 (month known; exact day unknown).',date_precision:'month',date_year:2025,date_month:11};
const importedVisit={...base,id:'historical-visit',type:'Imported Other',note:'Campus visit completed in June 2026.',date_precision:'month',date_year:2026,date_month:6};
assert.equal(views.journeyEventKind(importedCamp),'camp');assert.equal(views.journeyEventKind(importedVisit),'visit');
assert.equal(views.journeyEventKind({...importedCamp,note:'Invited to prospect camp'}),null);assert.equal(views.journeyEventKind({...importedCamp,type:'Email Sent'}),null);
assert.equal(views.earliestDatedJourney([{id:'unknown',date_precision:'unknown'},importedCamp]).id,'historical-camp');
assert.equal(views.countJourneyEvents([importedCamp,importedVisit],[],'2026-12-08'),2);
assert.equal(views.countJourneyEvents([{...base,id:'camp',type:'College Camp',date:'2026-01-01'}],[{...base,id:'event',type:'College Camp',date:'2026-01-01'}],'2026-12-08'),1);
const stageOnly=views.deriveJourneyMilestones([],[],[],[{...base,status:'Decision'}],'2026-12-08');assert.equal(stageOnly.length,0,'Offer stage is not an award milestone');
assert.equal(views.deriveJourneyMilestones([],[],[],[{...base,status:'Visit/Camp'}],'2026-12-08').length,0);
const sg=views.journeySchoolGroups(history,[{...base,status:'Offer'},{college_id:'z',colleges:{id:'z',name:'Archived'},archived_at:'2026-01-01'}]);
assert.equal(views.filterJourneySchools(sg,'active','activity','',{}).length,1);assert.equal(views.filterJourneySchools(sg,'archived','name','',{}).length,1);assert.equal(views.filterJourneySchools(sg,'top','rank','',{s:1})[0].school.id,'s');
assert(athlete.includes('Back to By School')&&athlete.includes('Earliest known date')&&athlete.includes('visibleSchools.map')&&!athlete.includes('What this means:'));
console.log('Journey final polish: conservative historical attendance, offer-stage separation, earliest known date, deduplicated event evidence and school views verified.');

assert.equal(h.filterJourney([importedCamp],{...filter,query:'',school:'',coach:'',kind:'event',type:'',source:'',direction:'',bounds:{from:'',to:''},categoryFor:i=>views.journeyEventKind(i)?'event':h.journeyCategory(i)}).length,1);

assert(controls.includes('flex flex-wrap items-end gap-3')&&controls.includes('min-w-0 flex-[1_1_430px]')&&controls.includes('{orderControl}</div></div></div>{more&&'),'Compact Journey toolbar shares one wrapping row and preserves advanced controls');
assert(athlete.includes('sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.15fr)_minmax(0,0.85fr)]')&&athlete.includes('whitespace-nowrap">Sort by<span'),'Responsive primary filters and aligned sorting label');
console.log('Journey compact single-row desktop toolbar source checks passed.');

const namedVisit={id:'named-visit',college_id:'s',colleges:{id:'s',name:'Example College'},type:'Imported Other',date:'2025-08-09',date_precision:'exact',note:'Attended Example College campus visit and prospect camp.'};
assert.equal(views.journeyEventKind(namedVisit),'visit');
const namedMilestones=views.deriveJourneyMilestones([namedVisit],[],[],[],'2026-12-08');
assert.equal(namedMilestones.find(m=>m.kind==='visit').dateLabel,'August 9, 2025');
assert.equal(namedMilestones.find(m=>m.kind==='visit').title,'First Campus Visit');
assert(namedMilestones.some(m=>m.kind==='camp'));
assert.equal(views.journeyEventKind({...namedVisit,note:'Planning to attend Example College campus visit and prospect camp.'}),null);
assert.equal(views.journeyEventKind({...namedVisit,note:'Attended Another College campus visit.'}),null);
assert.equal(views.journeyMilestoneDateLabel({date_precision:'month',date_year:2024,date_month:11}),'November 2024');
assert.equal(views.journeyMilestoneDateLabel({date_precision:'year',date_year:2024}),'2024');
assert.equal(views.journeyMilestoneDateLabel({date_precision:'unknown'}),'Date unknown');
assert.equal(views.deriveJourneyMilestones([], [{...base,offer_type:'estimate',offer_date:'2026-01-01'}],[],[{...base,status:'Offer'}],'2026-12-08').length,1);
assert.equal(views.defaultJourneySchoolSort('active'),'activity');assert.equal(views.defaultJourneySchoolSort('top'),'rank');assert.equal(views.defaultJourneySchoolSort('archived'),'recent');assert.equal(views.defaultJourneySchoolSort('all'),'activity');
assert(athlete.includes('Date Not Recorded')&&athlete.includes('group.key==="dated"&&index<group.rows.length-1')&&!athlete.includes('m.kind==="offer-stage"'));
assert(athlete.includes('setSchoolSort(defaultJourneySchoolSort(value))')&&athlete.includes('setSchoolSort(e.target.value as JourneySchoolSort)'));
console.log('Milestone date formatting, explicitly recorded named campus visit, undated grouping, no stage-only award milestones and context-aware school sorting passed.');
