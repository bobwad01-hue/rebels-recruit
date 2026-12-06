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
