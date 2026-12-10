'use client';
import {useEffect,useRef,useState} from 'react';
import {Bold,Italic,Underline,Link as LinkIcon,List,ListOrdered,Paperclip,X,ChevronDown,UserRound,School,FilePlus} from 'lucide-react';
import { EMAIL_FONTS, EMAIL_SIZES, emailFontCss, emailSizeCss, emailColorCss, safeEmailFontStyle } from '@/lib/email-fonts';
import { chooseEmailEditorRange } from '@/lib/email-editor-selection';
import { EMAIL_PERSONALIZATION_FIELDS, emailPersonalizationKey, emailPersonalizationToken, normalizeEmailPersonalizationTokens, type EmailPersonalizationKey, type EmailPersonalizationValues } from '@/lib/email-personalization';
export type EmailAttachment={name:string;type:string;data:string;size:number};
type Props={value:string;html?:string;onChange:(plain:string,html:string)=>void;attachments:EmailAttachment[];onAttachmentsChange:(files:EmailAttachment[])=>void;disabled?:boolean;compact?:boolean;attachmentInputId?:string;personalizationValues?:EmailPersonalizationValues;onSaveTemplate?:()=>void;saveTemplateDisabled?:boolean};
// The editor displays live coach values, but the saved draft keeps reusable tokens.
// Temporarily substitute token text inside noneditable chips when extracting plain text.
function plainFrom(el:HTMLElement){
  // Work on an offscreen clone: touching the live chips while typing can
  // disturb the browser selection and cause the caret to jump.
  if(!el.querySelector('[data-rltnl-field]'))return (el.innerText||'').replace(/\u00a0/g,' ').replace(/\r\n?/g,'\n');
  const clone=el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll<HTMLElement>('[data-rltnl-field]').forEach(chip=>{
    const key=emailPersonalizationKey(chip.dataset.rltnlField||'');
    if(key)chip.replaceWith(document.createTextNode(emailPersonalizationToken(key)));
  });
  clone.style.cssText='position:fixed;left:-99999px;top:0;opacity:0;pointer-events:none';
  document.body.appendChild(clone);
  try{return (clone.innerText||'').replace(/\u00a0/g,' ').replace(/\r\n?/g,'\n')}
  finally{clone.remove()}
}
function htmlFrom(el:HTMLElement){
  const clone=el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll<HTMLElement>('[data-rltnl-field]').forEach(chip=>{
    const key=emailPersonalizationKey(chip.dataset.rltnlField||'');
    if(key)chip.replaceWith(document.createTextNode(emailPersonalizationToken(key)));
  });
  return clone.innerHTML;
}
function createPersonalizationChip(key:EmailPersonalizationKey,values:EmailPersonalizationValues){
  const span=document.createElement('span');
  span.dataset.rltnlField=key;
  span.contentEditable='false';
  span.className='inline rounded-md border border-red-200 bg-red-50 px-1.5 py-0.5 font-semibold text-red-800';
  const field=EMAIL_PERSONALIZATION_FIELDS.find(item=>item.key===key)!;
  span.title=field.label+' · fills automatically for each coach';
  const value=String(values[key]||'').trim();
  span.textContent=value||field.label;
  if(!value)span.className='inline rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-900';
  return span;
}
function hydratePersonalizationTokens(root:HTMLElement,values:EmailPersonalizationValues){
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const nodes:Text[]=[];
  while(walker.nextNode())nodes.push(walker.currentNode as Text);
  for(const node of nodes){
    const raw=node.textContent||'';
    const normalized=normalizeEmailPersonalizationTokens(raw);
    const regex=/{{(coachLastName|coachFirstName|coachFullName|collegeName)}}/g;
    if(!regex.test(normalized))continue;
    regex.lastIndex=0;
    const fragment=document.createDocumentFragment();
    let from=0;let match:RegExpExecArray|null;
    while((match=regex.exec(normalized))){
      if(match.index>from)fragment.appendChild(document.createTextNode(normalized.slice(from,match.index)));
      fragment.appendChild(createPersonalizationChip(match[1] as EmailPersonalizationKey,values));
      from=match.index+match[0].length;
    }
    if(from<normalized.length)fragment.appendChild(document.createTextNode(normalized.slice(from)));
    node.replaceWith(fragment);
  }
}
// Drafts are stored in the browser. Sanitize before putting any stored HTML
// back into a contentEditable element; pasted rich HTML is sanitized before insertion.
const EDITOR_TAGS=new Set(['b','strong','i','em','u','a','ul','ol','li','br','div','p','span','font']);
const DROP_TAGS=new Set(['script','style','iframe','object','embed','form','input','button','svg','math','img','video','audio']);
function safeDraftHtml(html:string,values:EmailPersonalizationValues={}):string {
  const parsed=new DOMParser().parseFromString(html,'text/html');
  const output=document.createElement('div');
  function clean(node:Node):Node|null {
    if(node.nodeType===Node.TEXT_NODE)return document.createTextNode(node.textContent||'');
    if(node.nodeType!==Node.ELEMENT_NODE)return null;
    const source=node as HTMLElement,tag=source.tagName.toLowerCase();
    if(DROP_TAGS.has(tag))return null;
    const el=document.createElement(EDITOR_TAGS.has(tag)?tag:'span');
    if(tag==='a'){
      const href=source.getAttribute('href')||'';
      if(/^(https?:\/\/|mailto:)/i.test(href))el.setAttribute('href',href);
    }else if(tag==='font'){
      const family=source.getAttribute('face')||'',size=source.getAttribute('size')||'';
      if(emailFontCss(family)){
        const found=EMAIL_FONTS.find(f=>f.css===emailFontCss(family));
        if(found)el.setAttribute('face',found.value);
      }
      const color=emailColorCss(source.getAttribute('color')||'');
      if(color)el.setAttribute('color',color);
      if(emailSizeCss(size)){
        const found=EMAIL_SIZES.find(s=>s.css===emailSizeCss(size));
        if(found)el.setAttribute('size',found.value);
      }
    }else if(tag==='span'){
      const style=safeEmailFontStyle(source.getAttribute('style')||'');
      if(style)el.setAttribute('style',style);
    }
    for(const child of Array.from(source.childNodes)){
      const next=clean(child);
      if(next)el.appendChild(next);
    }
    return el;
  }
  for(const child of Array.from(parsed.body.childNodes)){
    const next=clean(child);
    if(next)output.appendChild(next);
  }
  // Clipboard HTML often includes source-code indentation between paragraphs.
  // Ignore a single structural newline between blocks, not explicit <br> tags
  // or intentional multiline text within a paragraph.
  const blockTags=new Set(['P','DIV','UL','OL','LI']);
  function removeBlockIndentation(root:HTMLElement){
    for(const child of Array.from(root.childNodes)){
      if(child.nodeType===Node.ELEMENT_NODE){removeBlockIndentation(child as HTMLElement);continue;}
      if(child.nodeType!==Node.TEXT_NODE||!/^\s*$/.test(child.textContent||''))continue;
      const raw=(child.textContent||'').replace(/\r\n?/g,'\n');
      if(!/^[ \t]*\n?[ \t]*$/.test(raw))continue;
      const before=child.previousSibling,after=child.nextSibling;
      if(before?.nodeType===Node.ELEMENT_NODE&&after?.nodeType===Node.ELEMENT_NODE&&blockTags.has((before as Element).tagName)&&blockTags.has((after as Element).tagName))child.remove();
    }
  }
  removeBlockIndentation(output);
  hydratePersonalizationTokens(output,values);
  return output.innerHTML;
}
// The live browser selection is authoritative for toolbar buttons. A saved Range can
// become stale when the user makes a new selection and releases the mouse outside
// the editor. Restoring that stale range would format unrelated paragraphs.
function rangeIsInEditor(editor: HTMLElement, range: Range | null): range is Range {
  return !!range && editor.contains(range.startContainer) && editor.contains(range.endContainer);
}
function currentEditorRange(editor: HTMLElement): Range | null {
  const selection=window.getSelection();
  if(!selection?.rangeCount)return null;
  const range=selection.getRangeAt(0);
  return rangeIsInEditor(editor,range)?range.cloneRange():null;
}
function RichEmailEditor({value,html='',onChange,attachments,onAttachmentsChange,disabled,compact=false,attachmentInputId,personalizationValues={},onSaveTemplate,saveTemplateDisabled=false}:Props){const ref=useRef<HTMLDivElement>(null),fileRef=useRef<HTMLInputElement>(null),lastValue=useRef(''),lastHtml=useRef(''),savedRange=useRef<Range|null>(null);const [linkOpen,setLinkOpen]=useState(false),[linkUrl,setLinkUrl]=useState(''),[selectedFont,setSelectedFont]=useState('Arial'),[selectedSize,setSelectedSize]=useState('3'),[selectedColor,setSelectedColor]=useState('#111827'),[personalizationOpen,setPersonalizationOpen]=useState(false);const personalizationMenu=useRef<HTMLDivElement>(null),personalizationButton=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(!personalizationOpen)return;const outside=(e:PointerEvent)=>{if(!personalizationMenu.current?.contains(e.target as Node))setPersonalizationOpen(false)};const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){setPersonalizationOpen(false);personalizationButton.current?.focus();e.stopPropagation();}};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key,true);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key,true)}},[personalizationOpen]);
 useEffect(()=>{
   const editor=ref.current;
   if(!editor||(value===lastValue.current&&html===lastHtml.current))return;
   if(html.trim())editor.innerHTML=safeDraftHtml(html,personalizationValues);
   else {editor.innerText=value;hydratePersonalizationTokens(editor,personalizationValues)}
   lastValue.current=value;
   lastHtml.current=html;
 },[value,html]);
 // Coach information can load after the draft: refresh chip labels without
 // overwriting the athlete's edits or moving their cursor.
 useEffect(()=>{
   const editor=ref.current;if(!editor)return;
   editor.querySelectorAll<HTMLElement>('[data-rltnl-field]').forEach(chip=>{
     const key=emailPersonalizationKey(chip.dataset.rltnlField||'');
     if(!key)return;
     const updated=createPersonalizationChip(key,personalizationValues);
     chip.textContent=updated.textContent;
     chip.className=updated.className;
   });
 },[personalizationValues.coachFirstName,personalizationValues.coachLastName,personalizationValues.coachFullName,personalizationValues.collegeName]);
 function emit(){if(!ref.current)return;const plain=plainFrom(ref.current);const markup=htmlFrom(ref.current);lastValue.current=plain;lastHtml.current=markup;onChange(plain,markup)}
 function rememberSelection(){const editor=ref.current;if(!editor)return;const range=currentEditorRange(editor);if(range)savedRange.current=range}
 function insertPersonalizationAtCaret(key:EmailPersonalizationKey){
   const editor=ref.current;
   if(!editor||disabled)return;
   const range=currentEditorRange(editor)||(rangeIsInEditor(editor,savedRange.current)?savedRange.current.cloneRange():null)||document.createRange();
   if(!editor.contains(range.startContainer)||!editor.contains(range.endContainer)){range.selectNodeContents(editor);range.collapse(false)}
   range.deleteContents();
   const chip=createPersonalizationChip(key,personalizationValues);
   range.insertNode(chip);
   range.setStartAfter(chip);range.collapse(true);
   editor.focus();
   const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(range);
   savedRange.current=range.cloneRange();
   emit();
 }
 function command(cmd:string,value?:string){
   const editor=ref.current;
   if(!editor)return;
   // Buttons keep focus with preventDefault on mousedown, so read the CURRENT
   // selection instead of blindly restoring an older selection snapshot.
   const live=currentEditorRange(editor);
   const saved=rangeIsInEditor(editor,savedRange.current)?savedRange.current.cloneRange():null;
   // Dropdowns and the link popup can move focus away from the editor; only
   // those actions are allowed to fall back to the last captured selection.
   const target=chooseEmailEditorRange(cmd,live,saved);
   editor.focus();
   const selection=window.getSelection();
   if(target){
     selection?.removeAllRanges();
     selection?.addRange(target);
   }else{
     // No current selection: place the caret at the end. Never select the
     // entire message or apply a stale multi-paragraph selection.
     const range=document.createRange();
     range.selectNodeContents(editor);
     range.collapse(false);
     selection?.removeAllRanges();
     selection?.addRange(range);
   }
   // Font commands should create standard <font> markup, not arbitrary CSS.
   if(cmd==='fontName'||cmd==='fontSize'||cmd==='foreColor')document.execCommand('styleWithCSS',false,'false');
   document.execCommand(cmd,false,value);
   rememberSelection();
   emit();
 }
 function openLink(){rememberSelection();setLinkOpen(v=>!v)}
 function addLink(){let url=linkUrl.trim();if(!url)return;if(!/^https?:\/\//i.test(url)&&!/^mailto:/i.test(url))url='https://'+url;command('createLink',url);setLinkUrl('');setLinkOpen(false)}
 async function addFiles(list:FileList|null){if(!list)return;const next=[...attachments];let total=next.reduce((n,a)=>n+a.size,0);for(const file of Array.from(list)){if(next.length>=5){alert('You can attach up to 5 files.');break}if(file.size>2_500_000){alert(`${file.name} is too large. Keep each attachment under 2.5 MB. For larger videos, use a shareable external link instead.`);continue}if(total+file.size>3_000_000){alert('Keep the combined attachment size under 3 MB. For larger videos, use a shareable external link instead.');break}const data=await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result||'').split(',')[1]||'');r.onerror=()=>reject(r.error);r.readAsDataURL(file)});next.push({name:file.name,type:file.type||'application/octet-stream',data,size:file.size});total+=file.size}onAttachmentsChange(next);if(fileRef.current)fileRef.current.value=''}
 const tool='h-11 min-w-11 sm:h-9 sm:min-w-9 px-2 rounded-lg border bg-white hover:bg-slate-50 flex items-center justify-center disabled:opacity-40 focus-visible:outline focus-visible:outline-red-600';
 const group='flex items-center gap-1.5 shrink-0';
 const divider=<span aria-hidden="true" className="h-6 border-l border-slate-300 hidden sm:block"/>;
 const colors=[['#111827','Default dark'],['#000000','Black'],['#475569','Slate'],['#b91c1c','Red'],['#1d4ed8','Blue'],['#047857','Green'],['#92400e','Brown'],['#7e22ce','Purple']];
 return <div className="mt-1 rounded-xl border bg-white overflow-visible focus-within:ring-2 focus-within:ring-red-100 focus-within:border-red-300"><div role="group" aria-label="Message toolbar" className="relative flex flex-wrap items-center gap-2 border-b bg-slate-50 p-2">
 <div className={group} data-toolbar-group="typography">
 <select aria-label="Font family" title="Font family" disabled={disabled} className="h-11 sm:h-9 min-w-[120px] max-w-[160px] rounded-lg border bg-white px-2 text-sm font-semibold disabled:opacity-40" value={selectedFont} onMouseDown={rememberSelection} onTouchStart={rememberSelection} onChange={e=>{const font=e.target.value;command('fontName',font);setSelectedFont(font)}}>
  {EMAIL_FONTS.map(font=><option key={font.value} value={font.value}>{font.label}</option>)}
 </select>
 <select aria-label="Text size" title="Text size" disabled={disabled} className="h-11 sm:h-9 min-w-[94px] rounded-lg border bg-white px-2 text-sm font-semibold disabled:opacity-40" value={selectedSize} onMouseDown={rememberSelection} onTouchStart={rememberSelection} onChange={e=>{const size=e.target.value;command('fontSize',size);setSelectedSize(size)}}>
  {EMAIL_SIZES.map(size=><option key={size.value} value={size.value}>{size.label}</option>)}
 </select>
 </div>{divider}
 <div className={group} data-toolbar-group="formatting">
 <button type="button" className={tool} title="Bold" aria-label="Bold" disabled={disabled} onMouseDown={e=>e.preventDefault()} onClick={()=>command('bold')}><Bold size={16}/></button>
 <button type="button" className={tool} title="Italic" aria-label="Italic" disabled={disabled} onMouseDown={e=>e.preventDefault()} onClick={()=>command('italic')}><Italic size={16}/></button>
 <button type="button" className={tool} title="Underline" aria-label="Underline" disabled={disabled} onMouseDown={e=>e.preventDefault()} onClick={()=>command('underline')}><Underline size={16}/></button>
 <label className="relative inline-flex items-center" title="Text color"><span aria-hidden="true" className="pointer-events-none absolute left-2 flex flex-col items-center font-bold leading-none text-sm">A<span className="mt-0.5 h-0.5 w-4 rounded" style={{backgroundColor:selectedColor}}/></span><select aria-label="Text color" title="Text color" className="h-11 w-[62px] appearance-none rounded-lg border bg-white pl-7 text-transparent sm:h-9 disabled:opacity-40" value={selectedColor} disabled={disabled} onMouseDown={rememberSelection} onTouchStart={rememberSelection} onKeyDown={rememberSelection} onChange={e=>{const color=e.target.value;command('foreColor',color);setSelectedColor(color)}}>{colors.map(([color,label])=><option key={color} value={color} style={{color,backgroundColor:'white'}}>{label}</option>)}</select><ChevronDown size={13} aria-hidden="true" className="pointer-events-none absolute right-2 text-slate-600"/></label>
 </div>{divider}
 <div className={group} data-toolbar-group="lists">
 <button type="button" className={tool} title="Bulleted list" aria-label="Bulleted list" disabled={disabled} onMouseDown={e=>e.preventDefault()} onClick={()=>command('insertUnorderedList')}><List size={16}/></button>
 <button type="button" className={tool} title="Numbered list" aria-label="Numbered list" disabled={disabled} onMouseDown={e=>e.preventDefault()} onClick={()=>command('insertOrderedList')}><ListOrdered size={16}/></button>
 </div>{divider}
 <div className={group} data-toolbar-group="insertion">
 <button type="button" className={tool} title="Attach Files" aria-label="Attach Files" disabled={disabled} onClick={()=>fileRef.current?.click()}><Paperclip size={16}/></button>
 <button type="button" className={tool} title="Insert link" aria-label="Insert Link" disabled={disabled} onMouseDown={e=>e.preventDefault()} onClick={openLink}><LinkIcon size={16}/></button>
 </div>{divider}
 <div className="flex flex-wrap items-center gap-1.5 min-w-0" data-toolbar-group="recruiting">
 <div ref={personalizationMenu} className="max-w-full lg:relative"><button ref={personalizationButton} type="button" aria-label="Insert Personalization" aria-expanded={personalizationOpen} disabled={disabled} className="flex h-11 items-center gap-1 rounded-lg border border-red-200 bg-white px-2 text-xs font-bold text-red-700 disabled:opacity-40 sm:h-9" onPointerDown={rememberSelection} onClick={()=>{rememberSelection();setPersonalizationOpen(v=>!v)}}>+ Insert Personalization <ChevronDown size={14}/></button>{personalizationOpen&&<div className="absolute left-2 top-full z-30 mt-1 w-64 lg:left-0 max-w-[calc(100vw-3rem)] rounded-xl border border-slate-200 bg-white p-2 shadow-xl"><p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">Insert dynamic field</p>{[...EMAIL_PERSONALIZATION_FIELDS].sort((a,b)=>['coachFirstName','coachLastName','coachFullName','collegeName'].indexOf(a.key)-['coachFirstName','coachLastName','coachFullName','collegeName'].indexOf(b.key)).map(field=><button type="button" key={field.key} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-slate-700 hover:bg-red-50 focus-visible:bg-red-50 focus-visible:outline-none" onMouseDown={e=>e.preventDefault()} onClick={()=>{setPersonalizationOpen(false);insertPersonalizationAtCaret(field.key)}}>{field.key==='collegeName'?<School size={16}/>:<UserRound size={16}/>} {field.label}</button>)}<p className="mt-1 border-t px-2 pt-2 text-xs text-slate-500">Fields automatically personalize for the selected recipient.</p></div>}</div>
 {onSaveTemplate&&<button type="button" className={tool+' gap-1.5 text-xs font-semibold text-slate-700'} title="Save as Template" disabled={disabled||saveTemplateDisabled} onClick={onSaveTemplate}><FilePlus size={16}/>Save as Template</button>}
 </div>
 <input id={attachmentInputId} ref={fileRef} type="file" multiple disabled={disabled} className="hidden" onChange={e=>addFiles(e.target.files)}/>
 </div>{linkOpen&&<div className="flex flex-col sm:flex-row gap-2 border-b bg-white p-2"><input className="input py-1.5 text-sm" autoFocus placeholder="Paste a URL" value={linkUrl} onChange={e=>setLinkUrl(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addLink()}}}/><button type="button" className="btn btn-red py-1.5 text-xs" onClick={addLink}>Add link</button><button type="button" className="btn py-1.5 text-xs" onClick={()=>setLinkOpen(false)}>Cancel</button></div>}<div ref={ref} aria-label="Email message" role="textbox" aria-multiline="true" contentEditable={!disabled} suppressContentEditableWarning onInput={()=>{rememberSelection();emit()}} onPaste={e=>{e.preventDefault();const pastedHtml=e.clipboardData.getData("text/html");const pastedText=e.clipboardData.getData("text/plain");if(pastedHtml){const cleaned=safeDraftHtml(pastedHtml,personalizationValues);if(cleaned.trim()){document.execCommand("insertHTML",false,cleaned);emit();return}}document.execCommand("insertText",false,pastedText);emit()}} onDrop={e=>{e.preventDefault();document.execCommand("insertText",false,e.dataTransfer.getData("text/plain"));emit()}} onKeyUp={rememberSelection} onMouseUp={rememberSelection} onBlur={()=>{emit()}} className={`${compact?"min-h-[220px] sm:min-h-[320px] lg:min-h-[360px]":"min-h-[220px] sm:min-h-[320px] lg:min-h-[360px]"} rr-rich-email-editor relative p-3 text-[16px] leading-6 outline-none whitespace-pre-wrap data-[empty=true]:before:pointer-events-none data-[empty=true]:before:absolute data-[empty=true]:before:text-slate-400 data-[empty=true]:before:content-[attr(data-placeholder)] break-words [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-7 [&_ol]:pl-7 [&_li]:list-item [&_li]:my-0.5`} style={{fontFamily:"Arial, Helvetica, sans-serif"}} data-empty={!value.trim()} data-placeholder="Write your email to the coach…"/>{attachments.length>0&&<div className="border-t bg-slate-50 p-3"><div className="text-xs font-black uppercase text-slate-500 mb-2">Attachments</div><div className="flex flex-wrap gap-2">{attachments.map((a,i)=><div key={`${a.name}-${i}`} className="flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-xs"><Paperclip size={13}/><span className="font-semibold max-w-[220px] truncate">{a.name}</span><span className="text-slate-500">{(a.size/1024/1024).toFixed(1)} MB</span><button type="button" title="Remove attachment" aria-label={"Remove attachment "+a.name} disabled={disabled} onClick={()=>onAttachmentsChange(attachments.filter((_,x)=>x!==i))}><X size={13}/></button></div>)}</div></div>}</div>}
export default RichEmailEditor;
