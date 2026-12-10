import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
function loadTs(path, dependencies = {}) {
  const code = ts.transpileModule(read(path), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  const execute = vm.runInNewContext('(function(exports, require, module) { ' + code + '\n})');
  execute(module.exports, (name) => {
    if (!(name in dependencies)) throw new Error('Unexpected dependency ' + name);
    return dependencies[name];
  }, module);
  return module.exports;
}
const fonts = loadTs('lib/email-fonts.ts');
const { chooseEmailEditorRange } = loadTs('lib/email-editor-selection.ts');
const { renderEmailHtml } = loadTs('lib/email-html.ts', { './email-fonts': fonts });
const editor = read('components/RichEmailEditor.tsx');
const composer = read('components/CoachActionBar.tsx');
const gmailSend = read('app/api/google/gmail/send/route.ts');

assert.deepEqual(Array.from(fonts.EMAIL_FONTS, font => font.label), ['Arial','Georgia','Verdana','Trebuchet MS','Times New Roman']);
assert.deepEqual(Array.from(fonts.EMAIL_SIZES, size => size.label), ['Small','Normal','Large']);
assert(editor.includes('aria-label="Font family"') && editor.includes('aria-label="Text size"'), 'Font and size controls must be accessible');
assert(editor.includes("command('fontName',font)") && editor.includes("command('fontSize',size)"), 'Font controls must format editor text');
assert(editor.includes('safeDraftHtml(html,personalizationValues)'), 'Saved HTML must be sanitized before restoration and personalization hydration');
assert(editor.includes('const live=currentEditorRange(editor);'), 'Formatting must inspect the current browser selection');
assert(editor.includes('chooseEmailEditorRange(cmd,live,saved)'), 'Formatting must use the tested selection policy');
assert(!editor.includes('onBlur={()=>{rememberSelection();emit()}}'), 'Blur must not overwrite the last selected text with a changed selection');
const previousWholeBody = { collapsed: false, text: 'Old selection: whole message' };
const currentlySelectedLine = { collapsed: false, text: 'Current selection: one line' };
const caret = { collapsed: true, text: '' };
assert.equal(chooseEmailEditorRange('bold', currentlySelectedLine, previousWholeBody), currentlySelectedLine, 'Bold must use the live one-line selection, not an old multi-paragraph selection');
assert.equal(chooseEmailEditorRange('italic', currentlySelectedLine, previousWholeBody), currentlySelectedLine, 'Italic must use the live selection');
assert.equal(chooseEmailEditorRange('underline', currentlySelectedLine, previousWholeBody), currentlySelectedLine, 'Underline must use the live selection');
assert.equal(chooseEmailEditorRange('bold', null, previousWholeBody), null, 'Bold must never apply an old selection after focus leaves the editor');
assert.equal(chooseEmailEditorRange('bold', caret, previousWholeBody), caret, 'Bold at the caret must not format the previous selection');
assert.equal(chooseEmailEditorRange('fontName', currentlySelectedLine, previousWholeBody), currentlySelectedLine, 'Font selection must prefer a new live selection');
assert.equal(chooseEmailEditorRange('fontName', null, previousWholeBody), previousWholeBody, 'Font dropdown must restore the selection when focus leaves the editor');
assert.equal(chooseEmailEditorRange('fontSize', caret, previousWholeBody), previousWholeBody, 'Font dropdown must preserve a captured selection if focus collapses it');
assert.equal(chooseEmailEditorRange('createLink', null, previousWholeBody), previousWholeBody, 'Link popup must restore the captured selection');
assert(editor.includes('onPaste={e=>{e.preventDefault()'), 'Pasted HTML must not inject unsafe markup into drafts');
assert(composer.includes('html={bodyHtml}'), 'Saved formatted HTML must be restored in the composer');
assert(!composer.includes('EmailVideoPicker') && !editor.includes('videoPicker'), 'Retired video picker must not return');
assert(editor.includes('title="Insert link"'), 'Rich editor must preserve normal link insertion');
assert(gmailSend.includes('renderEmailHtml(body,bodyHtml)'), 'Outgoing Gmail MIME HTML must use the formatted body');
assert(gmailSend.includes('font-size:16px;line-height:1.5'), 'Default Gmail text size must match the composer');

const formatted = renderEmailHtml('Hello Coach', '<font face="Georgia" size="4">Hello Coach</font>');
assert(formatted.includes('<span style="font-family:Georgia, serif;font-size:18px">Hello Coach</span>'), 'Font and size must survive Gmail HTML rendering');
const trebuchet = renderEmailHtml('Hello', '<font face="Trebuchet MS" size="2">Hello</font>');
assert(trebuchet.includes("font-family:'Trebuchet MS', Arial, sans-serif;font-size:13px"), 'Fonts with spaces must render safely: ' + trebuchet);
const times = renderEmailHtml('Hello', "<font face='Times New Roman' size='3'>Hello</font>");
assert(times.includes("font-family:'Times New Roman', Times, serif;font-size:16px"), 'Single-quoted font attributes must be preserved safely: ' + times);
const styled = renderEmailHtml('Coach', '<span style="font-family:Verdana;font-size:16px;color:red;background-image:url(javascript:alert(1))">Coach</span>');
assert(styled.includes('font-family:Verdana, sans-serif;font-size:16px'), 'Allowlisted CSS font formatting must survive');
assert(!styled.includes('background-image') && !styled.includes('color:red') && !styled.includes('javascript:'), 'Unapproved CSS must be stripped');
const unsupported = renderEmailHtml('Coach', '<font face="Comic Sans MS" size="7">Coach</font>');
assert(!unsupported.includes('Comic Sans') && !unsupported.includes('font-size:'), 'Unsupported fonts and sizes must be stripped');
const dangerous = renderEmailHtml('Coach', '<font face="Georgia" onclick="alert(1)">Coach</font><a href="javascript:alert(1)">bad</a>');
assert(!dangerous.includes('onclick') && !dangerous.includes('javascript:'), 'Unsafe attributes and links must be stripped');
console.log('Email font controls, exact-selection formatting, draft restoration, Gmail rendering, and style allowlist smoke tests passed.');

assert.equal(fonts.emailColorCss('#AbC'),'#aabbcc');
assert.equal(fonts.emailColorCss('rgb(185, 28, 28)'),'#b91c1c');
for(const bad of ['red','rgb(256,0,0)','rgba(0,0,0,0.5)','url(javascript:alert(1))','#fff;position:fixed'])assert.equal(fonts.emailColorCss(bad),null);
assert.equal(chooseEmailEditorRange('foreColor',currentlySelectedLine,previousWholeBody),currentlySelectedLine);
assert.equal(chooseEmailEditorRange('foreColor',null,previousWholeBody),previousWholeBody);
assert(renderEmailHtml('Color','<font color="#b91c1c">Color</font>').includes('<span style="color:#b91c1c">Color</span>'));
assert(renderEmailHtml('Color','<span style="color:rgb(29, 78, 216);background-image:url(javascript:alert(1))">Color</span>').includes('<span style="color:#1d4ed8">Color</span>'));
assert(!renderEmailHtml('Color','<font color="red;position:fixed">Color</font>').includes('position:fixed'));
assert(editor.includes("command('foreColor',color)")&&editor.includes("emailColorCss(source.getAttribute('color')||'')"),'Text color supported in editor and draft restoration');
console.log('Safe email colors, RGB normalization, selection restoration and rendered HTML checks passed.');

// Pasted semantic paragraphs must not visually collapse in Compose while
// appearing separated in the plain-text / rich email preview and sent MIME.
const editorCss=read('app/polish.css');
assert(editor.includes('rr-rich-email-editor')&&/\.rr-rich-email-editor p\s*\{\s*margin:\s*0 0 24px;\s*\}/.test(editorCss),'Restore one editor line of paragraph spacing');
assert(editorCss.includes('.rr-rich-email-editor > p:last-child { margin-bottom: 0; }'),'Avoid an extra margin after the final paragraph');
assert(editor.includes('removeBlockIndentation(output)')&&editor.includes('blockTags.has((before as Element).tagName)'),'Ignore clipboard HTML indentation between adjacent blocks');
assert.equal(renderEmailHtml('First paragraph.\n\nSecond paragraph.','<p>First paragraph.</p><p>Second paragraph.</p>'),'First paragraph.<br>&nbsp;<br>Second paragraph.');
assert(renderEmailHtml('Bold text.\n\nNext paragraph.','<p><strong>Bold</strong> text.</p><p>Next paragraph.</p>').includes('<strong>Bold</strong> text.<br><br>Next paragraph.'));
assert(renderEmailHtml('First line.\n\nNext line.','First line.<br><br>Next line.').includes('First line.<br>&nbsp;<br>Next line.'));
console.log('Pasted paragraph spacing, plain and rich HTML rendering checks passed.');

const listMarkup='<p><strong>Highlights:</strong></p><ul>\n<li><p>First bullet</p></li>\n<li><p>Second bullet</p></li>\n</ul><p>Next paragraph.</p>';
const renderedList=renderEmailHtml('Highlights:\nFirst bullet\nSecond bullet\n\nNext paragraph.',listMarkup);
assert(renderedList.includes('<li style="margin:0">First bullet</li><li style="margin:0">Second bullet</li>'),'Paragraph-wrapped bullets must remain compact in outgoing HTML: '+renderedList);
assert(renderedList.includes('<ul style="margin:0 0 24px;padding-left:28px">'),'List spacing must be explicitly controlled in email HTML');
const multiParagraphItem=renderEmailHtml('First\n\nSecond','<ul><li><p>First</p><p>Second</p></li></ul>');
assert(multiParagraphItem.includes('First<br><br>Second</li>'),'Intentional paragraphs inside a single list item must remain separate');
assert(renderEmailHtml('RLTNL Recruiting','<a href="https://www.rltnl.com">RLTNL Recruiting</a>').includes('<a href="https://www.rltnl.com">RLTNL Recruiting</a>'),'Pasted hyperlink retains destination');
assert(editorCss.includes('.rr-rich-email-editor li > p:last-child { margin-bottom: 0; }')&&editorCss.includes('.rr-rich-email-editor a[href] { color: #1556ad; text-decoration: underline; }'),'Compose must display compact bullets and visible links');
console.log('Pasted list paragraphs and visible hyperlink formatting checks passed.');

// Persist the same local HTML used in outgoing MIME; keep plain text for legacy records/search.
assert(gmailSend.includes('email_content:body,email_content_html:renderEmailHtml(body,bodyHtml)'));
const savedReader=read('components/SavedRichEmail.tsx');
assert(savedReader.includes("document.createElement('template')")&&!savedReader.includes('dangerouslySetInnerHTML')&&savedReader.includes("['https:','http:','mailto:'].includes(url.protocol)")&&savedReader.includes("dropped.has(tag)"));
assert(savedReader.includes("style.listStyleType=tag==='ul'?'disc':'decimal'")&&savedReader.includes('parsed?.html!==html'));
assert(read('components/RecruitingEmailReader.tsx').includes('<SavedRichEmail')&&read('components/JourneyEntryContent.tsx').includes('<SavedRichEmail'));
assert(read('app/api/journey/route.ts').includes('email_content,email_content_html,gmail_message_id'));
assert(read('app/parent/journey/page.tsx').includes('authorizedRows.filter')&&read('app/parent/journey/page.tsx').includes('.eq("athlete_user_id",ctx.athleteId).in("id",sentIds.slice(start,start+50))'));
for(const file of ['app/api/organization/recruiting-intelligence/route.ts','app/api/advisors/intelligence/route.ts'])assert(!read(file).includes('email_content_html'),'Private message HTML must not enter intelligence exports');
console.log('Saved outgoing email formatting, legacy fallback and scoped reader contracts checked.');

const staffActivity=read('app/advisors/activity/page.tsx');
assert(staffActivity.includes('resolvedRole=staffScope.role')&&staffActivity.includes("(resolvedRole==='advisor'?',email_content_html':'')"),'Formatted email selection must use the resolved staff role, not the search scope');
