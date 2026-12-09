"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {CheckCircle2,ChevronDown,ChevronUp,ArrowRight,Circle} from "lucide-react";
import {createClient} from "@/lib/supabase-browser";
type Step={id:string;label:string;href?:string;completed?:boolean;locked?:boolean};
type Role="parent"|"advisor"|"team_admin"|"admin";
const labels:Record<Role,string>={parent:"Parent / Guardian",advisor:"Advisor",team_admin:"Team Admin",admin:"Organization Admin"};
export default function RoleGettingStarted({role,steps,needsSetup=false}:{role:Role;steps:Step[];needsSetup?:boolean}){
 const [storageKey,setStorageKey]=useState(""),[ready,setReady]=useState(false),[eligible,setEligible]=useState(false),[dismissed,setDismissed]=useState(false),[expanded,setExpanded]=useState(false),[reviewed,setReviewed]=useState<string[]>([]);
 useEffect(()=>{let live=true;setReady(false);(async()=>{
  const sp=new URLSearchParams(window.location.search);if(sp.has("previewRole"))return;
  const c=createClient();const{data:{user}}=await c.auth.getUser();if(!user||!live)return;
  const{data:p,error}=await c.from("profiles").select("profile_completed_at").eq("id",user.id).maybeSingle();
  if(error||!p?.profile_completed_at||!live)return;
  const key="rltnl:onboarding:v1:"+user.id+":"+role;
  let started=false,skipped=false,saved:string[]=[];const force=sp.get("setup")==="1";
  try{started=localStorage.getItem(key+":started")==="1";skipped=localStorage.getItem(key+":dismissed")==="1";const raw=JSON.parse(localStorage.getItem(key+":reviewed")||"[]");saved=Array.isArray(raw)?raw.filter((v:unknown)=>typeof v==="string"):[]}catch{}
  const fresh=Date.now()-Date.parse(p.profile_completed_at)<30*86400000;
  if(force||fresh||needsSetup||started){try{localStorage.setItem(key+":started","1")}catch{}}
  if(!live)return;setStorageKey(key);setReviewed(saved);setEligible(force||fresh||needsSetup||started);setDismissed(skipped&&!force);setExpanded(force);setReady(true);
 })().catch(()=>{});return()=>{live=false}},[role,needsSetup]);
 const done=(s:Step)=>s.completed===undefined?reviewed.includes(s.id):s.completed;
 const completed=steps.filter(done).length;
 if(!ready||!eligible||dismissed||completed===steps.length)return null;
 function toggle(id:string){setReviewed(old=>{const next=old.includes(id)?old.filter(v=>v!==id):[...old,id];try{localStorage.setItem(storageKey+":reviewed",JSON.stringify(next))}catch{}return next})}
 const next=steps.find(s=>!done(s)&&!s.locked&&s.href);
 return <section aria-label={labels[role]+" getting started"} className="mt-5 mb-5 rounded-xl border border-slate-200 bg-white p-4">
  <div className="flex items-start justify-between gap-3"><div><div className="rr-eyebrow">GETTING STARTED</div><h2 className="font-black text-base">{labels[role]} setup</h2></div><button type="button" className="text-xs font-semibold text-slate-500 underline" onClick={()=>{try{localStorage.setItem(storageKey+":dismissed","1")}catch{}setDismissed(true)}}>Skip for Now</button></div>
  <div className="mt-3 flex items-center gap-3"><div className="h-2 bg-slate-100 rounded-full flex-1 overflow-hidden"><div className="h-full bg-red-600" style={{width:completed/steps.length*100+"%"}}/></div><span className="text-xs font-semibold text-slate-600">{completed} of {steps.length}</span></div>
  <div className="mt-3 flex flex-wrap gap-3 items-center">{next&&<Link href={next.href!} className="btn btn-red text-xs">{next.label}<ArrowRight size={14}/></Link>}<button type="button" aria-expanded={expanded} className="inline-flex gap-1 items-center text-sm font-semibold" onClick={()=>setExpanded(v=>!v)}>{expanded?"Hide steps":"View steps"}{expanded?<ChevronUp size={15}/>:<ChevronDown size={15}/>}</button></div>
  {expanded&&<div className="mt-3 border-t pt-3 space-y-2">{steps.map(s=><div key={s.id} className="flex items-center gap-2 rounded-lg border p-2.5">{done(s)?<CheckCircle2 size={17} className="text-green-600 shrink-0"/>:<Circle size={17} className="text-slate-400 shrink-0"/>}<div className="flex-1 text-sm">{s.href&&!s.locked?<Link href={s.href} className="font-semibold hover:underline">{s.label}</Link>:<span>{s.label}{s.locked?" (after athlete access)":""}</span>}</div>{s.completed===undefined&&!s.locked&&<button type="button" className="text-xs font-semibold text-slate-600 underline" onClick={()=>toggle(s.id)}>{done(s)?"Undo":"Mark done"}</button>}</div>)}<p className="text-xs text-slate-500">If you have more than one role, use Switch View in your account menu.</p></div>}
 </section>
}
