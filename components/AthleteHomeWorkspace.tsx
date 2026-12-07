'use client';
import {useState,type ReactNode} from 'react';
import Link from 'next/link';
import {School,ListChecks,CalendarDays,ArrowRight} from 'lucide-react';
import WorkspaceTabs from '@/components/WorkspaceTabs';
import {useHomeHiddenMoves} from '@/components/HomeNextMove';
import {visibleRecruitingMoves} from '@/lib/recruiting-planning';
import type {Move} from '@/components/SmartNextMoves';

const tabs=[{value:'schools',label:'My Schools',icon:School},{value:'steps',label:'Next Steps',icon:ListChecks},{value:'events',label:'Upcoming Events',icon:CalendarDays}] as const;
type Tab=typeof tabs[number]['value'];
export default function AthleteHomeWorkspace({schools,nextSteps,events,moves,athleteId,preview,unavailable,gamePlanHref}:{schools:ReactNode;nextSteps:ReactNode;events:ReactNode;moves:Move[];athleteId:string;preview:boolean;unavailable:boolean;gamePlanHref:string}){
 const [tab,setTab]=useState<Tab>('schools');
 const {hidden,ready}=useHomeHiddenMoves(athleteId,preview);
 const suggestions=ready&&!unavailable?visibleRecruitingMoves(moves,hidden).slice(1).filter(m=>m.kind!=='task').slice(0,3):[];
 return <WorkspaceTabs tabs={[...tabs]} value={tab} onChange={setTab} label="Athlete Home">
  {tab==='schools'?schools:tab==='events'?events:<div className="space-y-4">{nextSteps}
    <section className="card p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-black text-lg">Recommended Actions</h2><Link href={gamePlanHref} className="text-xs font-bold text-red-700 hover:underline">View Game Plan <ArrowRight size={12} className="inline"/></Link></div>
    {unavailable?<p role="alert" className="mt-3 text-sm text-amber-800">Recommendations are temporarily unavailable.</p>:!ready?<p className="mt-3 text-sm muted">Loading recommendations…</p>:suggestions.length?<div className="mt-2 divide-y">{suggestions.map(m=><Link href={m.href} key={m.id} className="block py-3 hover:text-red-700"><div className="text-sm font-semibold">{m.title}</div><p className="muted text-xs mt-1">{m.detail}</p><span className="mt-2 inline-flex items-center gap-1 text-xs font-bold">{m.action}<ArrowRight size={12}/></span></Link>)}</div>:<p className="mt-3 text-sm muted">No additional recommendations right now.</p>}
    </section>
  </div>}
 </WorkspaceTabs>;
}
