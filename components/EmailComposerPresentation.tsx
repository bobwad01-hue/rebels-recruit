'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {CheckCircle2,ChevronRight,Eye,FilePlus,Paperclip,Send,Trash2,X} from 'lucide-react';
import {renderEmailHtml} from '@/lib/email-html';
import type {EmailAttachment} from '@/components/RichEmailEditor';

export function ComposerDialog({title,children,onClose,closeDisabled=false}:{title:string;children:ReactNode;onClose:()=>void;closeDisabled?:boolean}){
 const closeRef=useRef<HTMLButtonElement>(null),dialogRef=useRef<HTMLElement>(null),onCloseRef=useRef(onClose);
 onCloseRef.current=onClose;
 useEffect(()=>{
  const previous=document.activeElement as HTMLElement|null;
  closeRef.current?.focus();
  const handler=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onCloseRef.current();return}
   if(e.key!=='Tab')return;
   const elements=Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')||[]);
   const first=elements[0],last=elements[elements.length-1];
   if(!first||!last)return;
   if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  };
  document.addEventListener('keydown',handler,true);
  return()=>{document.removeEventListener('keydown',handler,true);previous?.focus()}
 },[]);
 return createPortal(<div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-3 sm:p-6" onMouseDown={e=>{if(e.currentTarget===e.target)onClose()}}><section ref={dialogRef} role="dialog" aria-modal="true" aria-label={title} className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"><header className="flex shrink-0 items-center justify-between border-b px-4 py-3 sm:px-6"><h2 className="text-lg font-black">{title}</h2><button ref={closeRef} type="button" aria-label="Close dialog" className="btn" disabled={closeDisabled} onClick={onClose}><X size={18}/></button></header><div className="min-h-0 overflow-y-auto p-4 sm:p-6">{children}</div></section></div>,document.body);
}

export function EmailPreview({to,cc=[],subject,body,bodyHtml,attachments,missing=[],quote,quotePending,quoteError,onClose,onSend,busy=false,sendBlockedReason,sendError}:{to:string;cc?:string[];subject:string;body:string;bodyHtml:string;attachments:EmailAttachment[];missing?:string[];quote?:string;quotePending?:boolean;quoteError?:string;onClose:()=>void;onSend?:()=>void;busy?:boolean;sendBlockedReason?:string;sendError?:string}){
 // A sandboxed, network-disabled document renders the same MIME HTML helper as Gmail.
 const sendDisabled=busy||!!sendBlockedReason||missing.length>0||!!quotePending||!!quoteError;
 const html=renderEmailHtml(body,bodyHtml);
 const srcDoc='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><style>body{font:16px/1.5 Arial,Helvetica,sans-serif;margin:12px;overflow-wrap:anywhere;color:#111827}a{color:#1556ad;pointer-events:none}</style></head><body>'+html+'</body></html>';
 return <ComposerDialog title="Preview Email" closeDisabled={busy} onClose={()=>{if(!busy)onClose()}}><p className="mb-3 text-xs text-slate-500">Review your outgoing message before sending. Gmail verifies recipient and thread details when you send.</p><dl className="space-y-2 border-b pb-3 text-sm"><div className="flex gap-3"><dt className="w-16 shrink-0 font-bold">To</dt><dd className="min-w-0 break-all">{to||'No recipient selected'}</dd></div>{cc.length>0&&<div className="flex gap-3"><dt className="w-16 shrink-0 font-bold">CC</dt><dd className="min-w-0 break-all">{cc.join(', ')}</dd></div>}<div className="flex gap-3"><dt className="w-16 shrink-0 font-bold">Subject</dt><dd className="min-w-0 break-words">{subject||'No subject'}</dd></div></dl>{missing.length>0&&<p role="alert" className="my-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Complete these personalization fields: {missing.join(', ')}.</p>}<iframe title="Outgoing email message" tabIndex={-1} sandbox="" srcDoc={srcDoc} className="mt-3 h-[min(42vh,400px)] min-h-[220px] w-full rounded-lg border bg-white"/>{(quote||quotePending||quoteError)&&<section className="mt-3 rounded-lg border p-3"><h3 className="text-sm font-bold">Previous conversation (quoted)</h3>{quotePending?<p className="text-sm text-slate-500">Loading quoted history…</p>:quoteError?<p role="alert" className="text-sm text-red-700">{quoteError} Quoted history is not shown in this preview.</p>:<pre className="mt-2 max-h-64 overflow-y-auto whitespace-pre-wrap break-words font-sans text-sm">{quote}</pre>}</section>}{attachments.length>0&&<div className="mt-3 text-sm"><h3 className="font-bold">Attachments ({attachments.length})</h3>{attachments.map((a,i)=><p className="break-all text-slate-600" key={i}>{a.name} · {(a.size/1_000_000).toFixed(2)} MB</p>)}</div>}{sendError&&<p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{sendError}</p>}{onSend&&sendBlockedReason&&<p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{sendBlockedReason}</p>}<div className="mt-4 flex flex-wrap justify-end gap-2"><button type="button" className="btn" disabled={busy} onClick={onClose}>Back to editing</button>{onSend&&<button type="button" className={emailSendClass(sendDisabled)} disabled={sendDisabled} onClick={onSend}><Send size={16}/>{busy?"Sending…":"Send Email"}</button>}</div></ComposerDialog>;
}
export function SaveTemplateDialog({name,onName,onSave,notice,busy,onClose}:{name:string;onName:(s:string)=>void;onSave:()=>void;notice:string;busy:boolean;onClose:()=>void}){
 return <ComposerDialog title="Save as Template" onClose={onClose}><p className="text-sm text-slate-600">Save this subject and message for reuse. Your templates are private and sync across devices.</p><label className="mt-4 block text-sm font-bold">Template name<input className="input mt-1 w-full" value={name} maxLength={80} onChange={e=>onName(e.target.value)} placeholder="e.g. Tournament introduction" disabled={busy}/></label>{notice&&<p role="status" className="mt-3 text-sm text-slate-700">{notice}</p>}<div className="mt-4 flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>Close</button><button type="button" className="btn btn-red" disabled={busy||!name.trim()} onClick={onSave}><FilePlus size={16}/>Save Template</button></div></ComposerDialog>;
}
export function SignatureSummary({signature,embedded,children}:{signature:string;embedded:boolean;children:ReactNode}){
 const [expanded,setExpanded]=useState(false);
 return <div className="mt-2 rounded-xl border bg-slate-50 px-3 py-2" aria-label="Email signature preview">
  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
   <button type="button" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)} className="flex items-center gap-1 text-sm font-bold"><ChevronRight size={16} className={expanded?'rotate-90':''}/>My Email Signature</button>
   <span className={'ml-auto flex items-center gap-1 text-xs font-medium '+(signature||embedded?'text-emerald-700':'text-slate-500')}>{(signature||embedded)&&<CheckCircle2 size={14}/>} {embedded?'Already included in your message':signature?'Automatically included when sent':'No automatic signature'}</span>
   {children}
  </div>
  {expanded&&(embedded?<p className="mt-2 text-xs text-slate-600">This draft already contains a signature. No second copy will be added.</p>:signature?<pre className="mt-2 whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-slate-700">{signature}</pre>:<p className="mt-2 text-xs text-slate-600">No signature will be appended.</p>)}
 </div>;
}
export function PreviewButton({onClick,disabled}:{onClick:()=>void;disabled?:boolean}){return <button type="button" className="btn" onClick={onClick} disabled={disabled}><Eye size={16}/>Preview Email</button>}

export function AttachmentButton({inputId,disabled}:{inputId:string;disabled?:boolean}){return <button type="button" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40" disabled={disabled} onClick={()=>document.getElementById(inputId)?.click()}><Paperclip size={16}/>Attach</button>}

export function TemplateSaveButton({onClick,disabled}:{onClick:()=>void;disabled?:boolean}){return <button type="button" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40" disabled={disabled} onClick={onClick}><FilePlus size={16}/>Save as Template</button>}
export function DiscardButton({onClick,disabled}:{onClick:()=>void;disabled?:boolean}){return <button type="button" aria-label="Discard draft" title="Discard draft" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-40" disabled={disabled} onClick={onClick}><Trash2 size={19}/></button>}
export function StartingPoint({active,onSelect,disabled,allowSaved=true}:{active:'custom'|'rltnl'|'saved';onSelect:(mode:'custom'|'rltnl'|'saved')=>void;disabled?:boolean;allowSaved?:boolean}){return <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-bold">Starting point</span><div role="group" aria-label="Email writing approach" className="inline-flex max-w-full flex-wrap gap-0.5 rounded-xl border border-slate-200 bg-slate-100 p-1">{([{id:'custom',label:'Write My Own'},{id:'rltnl',label:'RLTNL Templates'},...(allowSaved?[{id:'saved',label:'My Templates'}]:[])] as {id:'custom'|'rltnl'|'saved';label:string}[]).map(item=><button type="button" key={item.id} aria-pressed={active===item.id} disabled={disabled} onClick={()=>onSelect(item.id)} className={'min-h-9 rounded-lg border px-3 py-1.5 text-xs font-bold transition disabled:opacity-40 '+(active===item.id?'border-red-300 bg-red-50 text-red-800 shadow-sm':'border-transparent text-slate-600 hover:bg-white')}>{item.label}</button>)}</div></div>}
export function DraftStatus({status}:{status:''|'saving'|'saved'|'restored'|'failed'}){if(!status)return null;return <span role="status" className={'inline-flex items-center gap-1 text-xs font-medium '+(status==='failed'?'text-amber-800':status==='saving'?'text-slate-500':'text-emerald-700')}>{(status==='saved'||status==='restored')&&<CheckCircle2 size={14}/>} {status==='saving'?'Saving draft…':status==='saved'?'Draft saved':status==='restored'?'Draft restored':'Draft not saved'}</span>}

// A disabled send must not carry the branded-red class at all.
export function emailSendClass(disabled:boolean){return disabled?'btn rr-email-send':'btn btn-red rr-email-send'}
