import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const ts=createRequire(import.meta.url)('typescript');
const mod={exports:{}};
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
vm.runInNewContext(ts.transpileModule(read('lib/advisor-alerts.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,Set,String,Date,Promise});
const {loadAdvisorAlerts,markAdvisorAlertsRead}=mod.exports;
const rows=[
 ...Array.from({length:253},(_,i)=>({id:'a'+i,user_id:'me',kind:'advisor_coach_reply',read_at:null,data:{athlete_user_id:'approved'}})),
 {id:'revoked',user_id:'me',kind:'advisor_coach_reply',read_at:null,data:{athlete_user_id:'revoked'}},
 {id:'other',user_id:'other',kind:'advisor_coach_reply',read_at:null,data:{athlete_user_id:'approved'}},
 {id:'unrelated',user_id:'me',kind:'other_kind',read_at:null,data:{athlete_user_id:'approved'}}
];
const assignments=[{id:'1',advisor_user_id:'me',athlete_user_id:'approved',status:'active'},{id:'2',advisor_user_id:'me',athlete_user_id:'revoked',status:'revoked'}];
let fail=false;
const db={from(table){
 let selected=table==='notifications'?rows:assignments,patch=null;
 const q={select(){return q},update(p){patch=p;return q},eq(k,v){selected=selected.filter(r=>r[k]===v);return q},in(k,vs){selected=selected.filter(r=>vs.includes(r[k]));return q},is(k,v){return q.eq(k,v)},order(){return q},range(a,b){return Promise.resolve({data:selected.slice(a,b+1),error:null})},then(resolve){if(fail)return resolve({error:new Error('write failed')});selected.forEach(r=>Object.assign(r,patch));return resolve({error:null})}};
 return q;
}};
let alerts=await loadAdvisorAlerts(db,'me');
assert.equal(alerts.length,253,'Pagination must not cap unread alerts at six or 250');
await markAdvisorAlertsRead(db,'me',['a0']);
assert.equal((await loadAdvisorAlerts(db,'me')).length,252);
const snapshot=(await loadAdvisorAlerts(db,'me')).map(a=>a.id);
rows.push({id:'new',user_id:'me',kind:'advisor_email_sent',read_at:null,data:{athlete_user_id:'approved'}});
await markAdvisorAlertsRead(db,'me',[...snapshot,'revoked','other','unrelated']);
assert.equal(JSON.stringify((await loadAdvisorAlerts(db,'me')).map(a=>a.id)),'["new"]');
for(const id of ['revoked','other','unrelated','new'])assert.equal(rows.find(r=>r.id===id).read_at,null);
fail=true;
await assert.rejects(markAdvisorAlertsRead(db,'me',['new']),/write failed/);
assert.equal(rows.find(r=>r.id==='new').read_at,null);
const ui=read('components/AdvisorCommunicationAlerts.tsx');
assert.match(ui,/Mark all as read/);assert.match(ui,/You're all caught up/);assert.match(ui,/clear\(alerts\.map\(a=>a\.id\),communications\)/);
assert.match(ui,/await markAdvisorAlertsRead/);assert.match(ui,/if\(success&&href\)/);
console.log('Advisor alerts: individual and bulk read, pagination, scope isolation, new-alert preservation and error handling passed.');
