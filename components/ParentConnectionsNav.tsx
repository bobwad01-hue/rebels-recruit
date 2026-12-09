import Link from 'next/link';
import {School,Users,Wallet} from 'lucide-react';
export default function ParentConnectionsNav({view,schoolCount,coachCount,hrefFor}:{view:'schools'|'coaches'|'offers';schoolCount:number;coachCount:number|null;hrefFor:(href:string)=>string}){
 const tabs=[{id:'schools',label:'Schools ('+schoolCount+')',icon:School,href:'/parent/connections'},{id:'coaches',label:'Coaches'+(coachCount==null?'':' ('+coachCount+')'),icon:Users,href:'/parent/connections?view=coaches'},{id:'offers',label:'Offers',icon:Wallet,href:'/parent/offers?view=recorded'}];
 return <nav aria-label="Connections views" className="flex gap-5 sm:gap-7 overflow-x-auto border-b border-slate-200 mb-3">{tabs.map(t=>{const Icon=t.icon;return <Link key={t.id} href={hrefFor(t.href)} aria-current={view===t.id?'page':undefined} className={'flex shrink-0 items-center gap-2 border-b-2 px-1 py-3 text-sm font-semibold focus-visible:outline focus-visible:outline-red-600 '+(view===t.id?'border-red-600 text-red-700':'border-transparent text-slate-600 hover:text-slate-900')}><Icon size={17} aria-hidden="true"/>{t.label}</Link>})}</nav>
}
