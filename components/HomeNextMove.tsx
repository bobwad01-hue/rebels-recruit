'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {Target,ArrowRight} from 'lucide-react';
import type {Move} from '@/components/SmartNextMoves';
import {visibleRecruitingMoves,type HiddenMoves} from '@/lib/recruiting-planning';
export function useHomeHiddenMoves(athleteId:string,preview:boolean){
 const [hidden,setHidden]=useState<HiddenMoves>({}),[ready,setReady]=useState(false);
 useEffect(()=>{function read(){try{setHidden(preview?{}:JSON.parse(localStorage.getItem('rltnl-next-moves:'+athleteId)||'{}')||{})}catch{setHidden({})}setReady(true)}read();window.addEventListener('storage',read);window.addEventListener('focus',read);return()=>{window.removeEventListener('storage',read);window.removeEventListener('focus',read)}},[athleteId,preview]);
 return {hidden,ready};
}
export default function HomeNextMove({moves,athleteId,preview,unavailable,composeHref}:{moves:Move[];athleteId:string;preview:boolean;unavailable?:boolean;composeHref:string}){
 const {hidden,ready}=useHomeHiddenMoves(athleteId,preview);
 if(unavailable)return <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">Recommendations are temporarily unavailable. Your saved recruiting records are unchanged.</div>;
 if(!ready)return <div className="rounded-xl border p-4 text-sm muted">Loading next step…</div>;
 const m=visibleRecruitingMoves(moves,hidden)[0];
 if(!m)return <div className="rounded-2xl border p-4"><div className="font-bold">You're caught up.</div><p className="muted text-sm mt-1">No active recommendations right now. Review your Game Plan whenever your priorities change. <Link href={composeHref} className="ml-1 font-bold text-red-700 underline">Compose an email</Link>.</p></div>;
 return <Link href={m.href} className="rr-priority-card p-3 sm:p-4 block rr-interactive-card min-w-0"><div className="flex items-start gap-3 min-w-0"><div className="h-8 w-8 rounded-lg bg-white border border-red-200 flex items-center justify-center shrink-0"><Target size={18}/></div><div className="flex-1 min-w-0"><div className="rr-eyebrow !mb-1">DO THIS NEXT</div><div className="font-black text-lg mt-1">{m.title}</div><p className="text-sm mt-1">{m.kind==='offer_review'?'Confirm financial terms, school fit and decision timelines.':m.detail}</p><div className="btn btn-red mt-3">{m.action}<ArrowRight size={15}/></div></div></div></Link>
}
