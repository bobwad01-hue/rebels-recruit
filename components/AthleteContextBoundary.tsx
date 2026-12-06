'use client';
import {Suspense,type ComponentType} from 'react';
import {useSearchParams,usePathname} from 'next/navigation';
// Remount data workspaces on a change of athlete or preview context, not on filter/tab changes.
function Scoped({page:Page}:{page:ComponentType}){
 const query=useSearchParams(),path=usePathname();
 const key=JSON.stringify([path,query.get('athlete'),query.get('previewRole'),query.get('previewAthlete'),query.get('previewOrg')]);
 return <Page key={key}/>;
}
export default function AthleteContextBoundary({page}:{page:ComponentType}){
 return <Suspense fallback={<div role="status" className="p-8 text-center text-sm text-slate-500">Loading athlete…</div>}><Scoped page={page}/></Suspense>;
}
