import Link from 'next/link';
import {ChevronRight} from 'lucide-react';
import type {ReactNode} from 'react';
export type ParentSupportItem={title:string;detail:string;href:string;icon:ReactNode};
export default function ParentSupportRows({items,hrefFor,compact=false}:{items:ParentSupportItem[];hrefFor:(href:string)=>string;compact?:boolean}){
 return <div className="mt-2 divide-y divide-slate-200">{items.map(item=><Link key={item.title} href={hrefFor(item.href)} className={"group flex items-center gap-3 rounded-md hover:text-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-600 "+(compact?"py-2":"py-3")}><span className="shrink-0 text-slate-500" aria-hidden="true">{item.icon}</span><span className="flex-1 min-w-0"><span className="block font-black text-sm">{item.title}</span>{item.detail&&<span className={compact?"block muted text-xs mt-0.5":"block muted text-sm mt-1"}>{item.detail}</span>}</span><ChevronRight size={16} className="shrink-0 text-slate-500 group-hover:text-red-700" aria-hidden="true"/></Link>)}</div>
}
