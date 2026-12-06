import type {ReactNode} from 'react';
import {CollegeLogo} from '@/components/RebelsRecruitUI';
export const EVENT_CARD_CLASS='border rounded-xl p-3.5 bg-white';
export function EventDateBlock({date}:{date:string}){const d=new Date(String(date).slice(0,10)+'T12:00:00');return <div className="shrink-0 rounded-lg bg-slate-50 border px-2.5 py-2 text-center min-w-[52px]"><div className="text-[10px] font-bold uppercase text-slate-500">{Number.isNaN(d.getTime())?'Date':d.toLocaleDateString('en-US',{month:'short'})}</div><div className="text-xl font-black">{Number.isNaN(d.getTime())?'—':String(date).slice(8,10)}</div></div>}
export function EventIdentity({date,school,children}:{date:string;school?:any;children:ReactNode}){return <div className="flex items-start gap-3"><EventDateBlock date={date}/>{school&&<CollegeLogo name={school.name} logoUrl={school.logo_url} website={school.website} size="lg"/>}<div className="min-w-0 flex-1">{children}</div></div>}
