import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),ts=require('typescript');
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
function load(p,modules={}){
 const mod={exports:{}};
 vm.runInNewContext(ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,require:name=>{assert.ok(name in modules,name);return modules[name]}});
 return mod.exports;
}
const {matchesTeamFilter,scopedTeamOptions,UNASSIGNED_TEAM}=load('lib/advisor-team-scope.ts');
const teams=[{id:'a',name:'A'},{id:'b',name:'B'},{id:'c',name:'C'}];
assert.equal(JSON.stringify(scopedTeamOptions(teams,[{user_id:'active',team_id:'a'},{user_id:'pending',team_id:'b'}],['c'],['active']).map(t=>t.id)),'["a","c"]');
assert.equal(matchesTeamFilter(UNASSIGNED_TEAM,[]),true);
assert.equal(matchesTeamFilter('c',['a']),false);
const {csvCell,summarizeRecruitingExport}=load('lib/recruiting-export-safety.ts',{'./recruiting-journey':load('lib/recruiting-journey.ts')});
assert.equal(csvCell('=1+1'),'"\'=1+1"');
assert.equal(csvCell('  +1'),'"\'  +1"');
assert.equal(csvCell(4),'"4"');
const fixture={schools:[{athlete_user_id:'a',college_id:'x',status:'Decision'},{athlete_user_id:'a',college_id:'y',status:'Researching',archived_at:'2026-01-01'},{athlete_user_id:'b',college_id:'z',status:'Decision'}],coaches:[{athlete_user_id:'a',college_id:'x'},{athlete_user_id:'a',college_id:'y'},{athlete_user_id:'a',college_id:'x',archived_at:'2026-01-01'}],interactions:[{athlete_user_id:'a',type:'Email Sent'},{athlete_user_id:'b',type:'Email Received'}],reminders:[{athlete_user_id:'a',status:'open'},{athlete_user_id:'a',status:'completed'}],tasks:[{athlete_user_id:'a',status:'completed'}]};
assert.equal(JSON.stringify(summarizeRecruitingExport('a',fixture)),JSON.stringify({schools:1,coaches:1,offerStage:1,sent:1,received:0,other:0,events:0,open:1}));
const sql=read('supabase/migrations/20261207174440_advisor_functional_hardening.sql');
assert.match(sql,/FOR SELECT TO authenticated/);
assert.match(sql,/aa\.advisor_user_id = \(SELECT auth\.uid\(\)\) AND aa\.status = 'active'/);
assert.doesNotMatch(sql,/FOR (INSERT|UPDATE|DELETE) TO authenticated/);
assert.match(sql,/USING \(public\.can_access_athlete\(user_id\)\)/);
assert.match(sql,/ALTER POLICY "tasks select"[\s\S]*?USING \(public\.can_access_athlete\(athlete_user_id\)\)/);
assert.match(sql,/ALTER POLICY "tasks update"[\s\S]*?USING \(public\.can_edit_athlete\(athlete_user_id\)\)[\s\S]*?WITH CHECK \(public\.can_edit_athlete\(athlete_user_id\)\)/);
const endpoint=read('app/api/advisors/intelligence/route.ts');
assert.match(endpoint,/eq\('advisor_user_id',user\.id\)\.eq\('status','active'\)/);
for(const path of ['app/api/advisors/intelligence/route.ts','app/api/organization/recruiting-intelligence/route.ts']){
 const src=read(path);
 for(const projection of src.matchAll(/select\(exportOnly\?'([^']+)'/g))assert.doesNotMatch(projection[1],/\b(note|notes|email_subject|email_content|description|next_step|location)\b/);
 assert.match(src,/Cache-Control':'private, no-store'/);
}
const ex=read('components/RecruitingIntelligenceExport.tsx');
assert.match(ex,/\+ 'export=1'|\+'export=1'/);
assert.match(ex,/allowed\.has\(a\.id\)/);
assert.match(ex,/ids\.has\(r\.athlete_user_id\)/);
assert.doesNotMatch(ex,/\bi\.(email_subject|note|email_content)\b/);
assert.match(read('app/intelligence/page.tsx'),/loadAdvisorTeamScope\(c,user\.id,athleteIds/);
console.log('Advisor hardening: team-scope fixtures, export counts and CSV safety, read-only offer and revocation policy contracts passed.');
