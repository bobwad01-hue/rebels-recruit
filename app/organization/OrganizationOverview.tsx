'use client';
import dynamic from 'next/dynamic';
const OrganizationCommandCenter=dynamic(()=>import('./OrganizationCommandCenter'),{ssr:false,loading:()=> <div className="rr-soft-surface p-6 text-sm text-slate-500">Loading team recruiting…</div>});
export default function OrganizationOverview({onTeam}:{onTeam?:(id:string)=>void}){return <section className="space-y-3"><OrganizationCommandCenter onTeam={onTeam}/></section>}
