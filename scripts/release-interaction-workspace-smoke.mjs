import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),ts=createRequire(import.meta.url)('typescript');
function load(p,imports={}){const module={exports:{}};vm.runInNewContext(ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:id=>imports[id],Intl,Date});return module.exports}
const planning=load('lib/recruiting-planning.ts'),h=load('lib/interaction-workspace.ts',{'@/lib/recruiting-planning':planning});
assert.equal(h.INTERACTION_TYPES.length,19);assert.equal(h.initiationForType('Email Sent','Coach'),'Athlete');assert.equal(h.initiationForType('Email Received','Athlete'),'Coach');
assert.equal(planning.localCalendarDay('America/Chicago',new Date('2026-12-06T02:00:00Z')),'2026-12-05');
assert.equal(h.followUpDate('2026-11-01','3','','2026-12-05'),'2026-12-08');assert.equal(h.followUpDate('2026-11-01','custom','2026-12-01','2026-12-05'),null);
assert(h.possibleDuplicateEmail('Email Sent',[{source:'automatic'}]));assert(!h.possibleDuplicateEmail('Email Received',[{source:'automatic'}]));
const contact=load('lib/coach-contact-status.ts');const dates=contact.latestRecordedCoachContacts([{coach_id:'c',type:'Email Received',date:'2026-12-01'},{coach_id:'c',type:'Email Sent',date:'2026-11-01'},{coach_id:'c',type:'College Camp',date:'2026-12-04'},{coach_id:'c',type:'Email Received',date:'2026-12-05',date_precision:'month'}]);assert.equal(dates.c,'2026-12-01');
for(const p of ['components/QuickAddMenu.tsx','app/activity/new/NewActivityForm.tsx']){const s=read(p);assert(s.includes('<InteractionKindFields')&&s.includes('<InteractionFollowUp')&&s.includes('await saveManualInteraction('));assert(s.includes('window.confirm('));}
const s=read('lib/save-manual-interaction.ts');assert(s.includes('Interaction saved, but the reminder could not be saved'));assert(s.includes("source:'manual'"));
console.log('Interaction type, calendar, duplicate warning, reminder partial failure and shared form checks passed.');
