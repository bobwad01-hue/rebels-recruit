'use client';
import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {Info} from 'lucide-react';

// Contextual help, available by keyboard, pointer and touch.
export default function ContextInfo({label,children}:{label:string;children:ReactNode}){
 const [open,setOpen]=useState(false);
 const id=useId(),root=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(!open)return;
  const outside=(event:PointerEvent)=>{if(event.target instanceof Node&&!root.current?.contains(event.target))setOpen(false)};
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){setOpen(false);button.current?.focus()}};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}
 },[open]);
 return <div ref={root} className="relative shrink-0"><button ref={button} type="button" aria-label={label} aria-expanded={open} aria-controls={id} onClick={()=>setOpen(v=>!v)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-600"><Info size={18} aria-hidden="true"/></button><div id={id} hidden={!open} className="absolute right-0 top-full z-30 mt-1 w-[min(20rem,calc(100vw-4rem))] rounded-xl border border-slate-200 bg-white p-3 text-left text-sm font-normal leading-relaxed text-slate-700 shadow-lg">{children}</div></div>
}
