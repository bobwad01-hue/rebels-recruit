'use client';
import {journeyMatch,journeyHighlight,type JourneySearchScope} from '@/lib/journey-search';
export default function JourneyMatchEvidence({entry,query,scope}:{entry:any;query:string;scope:JourneySearchScope}){
 if(!query.trim())return null;const result=journeyMatch(entry,query,scope);if(!result.matched||!result.evidence.length)return null;
 return <div className="mt-2 space-y-1 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-700"><div className="font-bold text-slate-600">{result.rank===3?'Direct school or coach match':result.rank===2?'School, coach or subject match':'Match in recorded details'}</div>{result.evidence.map(field=><div key={field.label} className="break-words"><span className="font-semibold">{field.label}: </span>{journeyHighlight(field.value,query,true).map((part,index)=>part.match?<mark key={index} className="rounded-sm bg-yellow-100 px-0.5 text-slate-900">{part.text}</mark>:<span key={index}>{part.text}</span>)}</div>)}</div>
}
