import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
function loadTs(path,deps={}){
 const js=ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const module={exports:{}};
 const fn=vm.runInNewContext('(function(exports,require,module){'+js+'\n})');
 fn(module.exports,name=>{if(!(name in deps))throw Error('Unknown dependency '+name);return deps[name]},module);
 return module.exports;
}
const formatter=loadTs('lib/recruiting-email-format.ts');
const {buildRecruitingEmailSignature,hasEmbeddedRecruitingSignature,withRecruitingEmailSignature}=loadTs('lib/recruiting-email-signature.ts',{'./recruiting-email-format':formatter});
const fields={name:'Maia Waddell',mobile:'8165551234',email:'maia@example.com',grad:'2028',sports:'https://example.com/maia',travelTeam:'KC Rebels',travelCoach:'Dan',travelCoachPhone:'8165559876',school:'Sample High',hsCity:'Independence',hsState:'MO',positions:'2B/OF',throwBat:'R/L',academic:'Biology'};
const standard=buildRecruitingEmailSignature(fields);
assert(standard.includes('Maia Waddell Profile Summary'));
assert(standard.includes('Mobile: 816-555-1234'));
assert(standard.includes('Travel Team: KC Rebels (Dan: 816-555-9876)'));
assert(standard.includes('High School: Sample High, Independence, MO'));
assert.equal(buildRecruitingEmailSignature(fields,{signatureMode:'none'}),'');
assert.equal(buildRecruitingEmailSignature(fields,{signatureMode:'custom',customSignature:'Thank you,\nMaia'}),'Thank you,\nMaia');
assert.equal(buildRecruitingEmailSignature(fields,{signatureMode:'none'},true),standard);
const added=withRecruitingEmailSignature('Hi Coach,\n\nA quick update.','<b>Hi Coach,</b><div>A quick update.</div>',standard);
assert.equal(added.added,true);
assert(added.body.endsWith(standard));
assert(added.bodyHtml.includes('<b>Hi Coach,</b>'));
assert(added.bodyHtml.includes('Maia Waddell Profile Summary'));
assert.equal(withRecruitingEmailSignature(added.body,added.bodyHtml,standard).added,false,'Signature must not be duplicated');
assert.equal(withRecruitingEmailSignature('Hi Coach,\n\n'+standard,'',standard).added,false);
assert.equal(hasEmbeddedRecruitingSignature('Old message\n\nMaia Waddell Profile Summary\nMobile: old number','New signature'),true,'Legacy saved templates must not gain a second profile footer');
assert.equal(withRecruitingEmailSignature('Hi','', '').body,'Hi','No signature mode must send unchanged body');
assert.equal(withRecruitingEmailSignature('Hi','', '').added,false);
const escaped=withRecruitingEmailSignature('Hi','<b>Hi</b>','Sincerely,\nA&B <C>');
assert(escaped.bodyHtml.includes('A&amp;B &lt;C&gt;'),'Custom signature must be escaped in formatted HTML');
assert(!escaped.bodyHtml.includes('A&B <C>'));
const quick=read('components/RecruitingQuickComposer.tsx');
const home=read('app/dashboard/page.tsx'),compose=read('app/compose-email/page.tsx');
assert(home.includes('<HomeWhereWeStand')&&home.includes('ph("/compose-email")')&&compose.includes('<AthleteEmailWorkspace/>')&&read('components/AthleteEmailWorkspace.tsx').includes('<RecruitingQuickComposer workspaceHeader'), 'Home must show ranked recruiting snapshot while Compose retains signature-aware composer');
const presentation=read('components/EmailComposerPresentation.tsx');
assert(quick.includes('<SignatureSummary')&&presentation.includes('aria-label="Email signature preview"'), 'Signature must be expandable before sending');
assert(presentation.includes('Automatically included when sent'));
assert(quick.includes('const prepared=withRecruitingEmailSignature(body,bodyHtml,emailSignature)'), 'Signature must be attached once on send');
assert(quick.includes('body:prepared.body,bodyHtml:prepared.bodyHtml'), 'Both plain and HTML email parts must include signature');
assert(quick.includes("if(id==='custom'){resetOwnSubject();setBody('');setAttachments([]);return}"), 'Write My Own must preserve blank message editor and clear attachments');
// Execute the shared template generator, not the previous inline setBody implementation.
const generatorStart=quick.indexOf(' function generatedTemplateText(');
const generatorEnd=quick.indexOf(' function applyTemplate(',generatorStart);
assert(generatorStart>=0&&generatorEnd>generatorStart,'Shared starter generator exists');
const generatorSource=quick.slice(generatorStart,generatorEnd);
const generatorJs=ts.transpileModule(generatorSource,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
const generate=vm.runInNewContext(generatorJs+'\ngeneratedTemplateText',{
 templates:[], profile:{signature:{}},
 starterById:()=>({label:'Introduction',subjectTemplate:'Intro',openings:[{text:'I am interested in {{college}}.'}],ask:'Could we connect?'}),
 values:college=>({college}),fill:(value,v)=>value.replace(/{{(\w+)}}/g,(_,key)=>v[key]),
 buildRecruitingEmailSubject:topic=>topic
});
const generated=generate('intro',0,'Sample College','Smith');
assert.equal(generated.body,'Hello Coach Smith,\n\nI am interested in Sample College.\n\nCould we connect?','Starter templates contain only greeting, opening and ask');
assert.equal(generate('intro',0).body,'Hello Coach,\n\nI am interested in your program.\n\nCould we connect?','Template selected before recipient has a safe generic greeting');
assert.equal(withRecruitingEmailSignature(generated.body,'',standard).body,generated.body+'\n\n'+standard,'Generated template gets one signature at send time');
assert(quick.includes('setBody(generated.body)')&&quick.includes('setBody(personalized.body)'),'Both initial selection and recipient personalization use the signature-free generator');
assert(quick.includes('setBody(item.body);setBodyHtml'), 'Saved templates must remain editable and reusable');
assert(quick.includes('onSaved={next=>setProfile'), 'Changing signature preferences must refresh the preview without overwriting the draft');
console.log('Quick Compose automatic signature preview, custom/none modes, legacy drafts and Gmail MIME formatting checks passed.');
