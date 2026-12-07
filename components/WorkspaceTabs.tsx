'use client';
import {useId,useRef,type KeyboardEvent,type ReactNode} from 'react';
import type {LucideIcon} from 'lucide-react';
export default function WorkspaceTabs<T extends string>({tabs,value,onChange,label,children,actions,sticky=false}:{sticky?:boolean;tabs:{value:T;label:string;icon:LucideIcon}[];value:T;onChange:(v:T)=>void;label:string;children:ReactNode;actions?:ReactNode}){
 const id=useId(),refs=useRef<Record<string,HTMLButtonElement|null>>({});
 function navigate(e:KeyboardEvent<HTMLButtonElement>,index:number){
  const next=e.key==='ArrowRight'?(index+1)%tabs.length:e.key==='ArrowLeft'?(index+tabs.length-1)%tabs.length:e.key==='Home'?0:e.key==='End'?tabs.length-1:-1;
  if(next<0)return;e.preventDefault();onChange(tabs[next].value);refs.current[tabs[next].value]?.focus();
 }
 return <><div className={"flex flex-wrap items-center gap-x-4 border-b border-slate-200 mb-5 "+(sticky?"sticky top-0 z-30 bg-[#f4f5f8]":"")}><div role="tablist" aria-label={label} className="flex min-w-0 gap-5 sm:gap-7 overflow-x-auto self-stretch">{tabs.map((tab,i)=>{const Icon=tab.icon,active=value===tab.value;return <button key={tab.value} ref={el=>{refs.current[tab.value]=el}} id={id+'-tab-'+tab.value} aria-controls={id+'-panel-'+tab.value} aria-selected={active} role="tab" tabIndex={active?0:-1} onKeyDown={e=>navigate(e,i)} onClick={()=>onChange(tab.value)} type="button" className={'shrink-0 flex items-center gap-2 border-b-2 px-1 py-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-red-600 '+(active?'border-red-600 text-red-700':'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300')}><Icon size={17} aria-hidden="true"/>{tab.label}</button>})}</div>{actions&&<div className="ml-auto shrink-0 my-1.5">{actions}</div>}</div><div role="tabpanel" id={id+'-panel-'+value} aria-labelledby={id+'-tab-'+value} tabIndex={0}>{children}</div></>;
}
