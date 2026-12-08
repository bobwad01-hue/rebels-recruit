'use client';
import {useEffect,useMemo,useState} from 'react';
import {Check,X,Info} from 'lucide-react';
import {createClient} from '@/lib/supabase-browser';
import {evaluateCollegeFit,fitPresentation,fitLabelClass} from '@/lib/college-fit';
import {useCollegeFitPrograms} from '@/lib/use-college-fit-programs';
import SchoolFitDetailsModal from '@/components/SchoolFitDetailsModal';

export default function SchoolFitCompatibility({athleteId,school,staffView,compact=false}:{athleteId:string;school:any;staffView?:'advisor'|'admin';compact?:boolean}){
 const c=useMemo(()=>createClient(),[]),[fit,setFit]=useState<any>(null),[drive,setDrive]=useState<{minutes:number}|undefined>(),[enrichment,setEnrichment]=useState<any>(null),[loaded,setLoaded]=useState(false),[details,setDetails]=useState(false);
 const programs=useCollegeFitPrograms(fit);
 useEffect(()=>{let active=true;setLoaded(false);setFit(null);setDrive(undefined);setEnrichment(null);setDetails(false);
 (async()=>{const [prefs,schoolData]=await Promise.all([c.from('college_fit_profiles').select('*').eq('user_id',athleteId).maybeSingle(),c.from('college_enrichment').select('climate_profile,undergraduate_enrollment,campus_setting,locale_code,total_cost_in_state,total_cost_out_of_state,source_year').eq('college_id',school?.id).maybeSingle()]);
 if(!active)return;setFit(prefs.error?null:prefs.data);setEnrichment(schoolData.error?null:schoolData.data);
 const location=[school?.city,school?.state].filter(Boolean).join(', ');
 if(location&&prefs.data?.max_drive_minutes){try{const r=await fetch('/api/maps/driving-times',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({locations:[location],athleteId,...(staffView?{staffView}:{})})});const j=r.ok?await r.json():{};if(active)setDrive(j.times?.[location])}catch{}}
 if(active)setLoaded(true);
 })().catch(()=>{if(active)setLoaded(true)});return()=>{active=false}},[c,athleteId,school?.id,school?.city,school?.state,staffView]);
 const result=useMemo(()=>school?evaluateCollegeFit({...school,enrichment},fit,drive,programs):null,[school,enrichment,fit,drive,programs.known,programs.matches,programs.pending]);
 if(!loaded)return <div className="mt-4 text-sm muted">Checking fit…</div>;
 if(!result)return <div className="mt-4 text-sm text-slate-600">School Fit not available.</div>;
 const display=fitPresentation(result);
 return <><div className={(compact?'text-sm':'mt-4 text-xl')+' font-black'}><span className={fitLabelClass(result)}>{display.label}</span></div><p className="muted text-xs mt-1">{result.evaluated} of {result.requested} preferences evaluated</p>{!compact&&<div className="mt-4 space-y-2">{result.factors.map(f=><div key={f.key} className="text-xs flex items-start gap-2">{f.matched?<Check size={14} className="text-emerald-700 shrink-0"/>:<X size={14} className="text-slate-500 shrink-0"/>}<span>{f.detail}</span></div>)}</div>}{compact&&drive?.minutes!=null&&<p className="text-xs text-slate-600 mt-1">Estimated drive: {Math.floor(drive.minutes/60)}h {drive.minutes%60}m</p>}<button type="button" aria-haspopup="dialog" className="mt-3 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 hover:underline" onClick={()=>setDetails(true)}><Info size={14}/>View match details</button>{details&&<SchoolFitDetailsModal schoolName={school.name} fitInfo={result} onClose={()=>setDetails(false)}/>}</>;
}
