'use client';
import {useEffect} from 'react';
import AthleteContextBoundary from '@/components/AthleteContextBoundary';
// Retain existing bookmarks; the destination independently verifies athlete access.
function LegacyParentGamePlan(){
 useEffect(()=>{const url=new URL(window.location.href);const view=url.searchParams.get('view');url.pathname='/parent';url.searchParams.set('view',view==='goals'?'goals':view==='overview'?'overview':'next');url.hash='';window.location.replace(url.pathname+url.search)},[]);
 return <div role="status" className="p-8 text-center text-sm text-slate-500">Opening Parent Home…</div>;
}
export default function ParentGoals(){return <AthleteContextBoundary page={LegacyParentGamePlan}/>;}
