'use client';
import {useEffect,useId,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import Link from 'next/link';
import {Check,ArrowUpRight,Info,ChevronDown} from 'lucide-react';
import {CollegeLogo} from '@/components/RebelsRecruitUI';
import {offerTotals,offerSpecificConsiderations,offerQuoteLabel,offerTypeLabel,offerStatusLabel,sortOffersByRank,offerAffordability} from '@/lib/offer-review';
import SchoolFitCompatibility from '@/components/SchoolFitCompatibility';
const one=(v:any)=>Array.isArray(v)?v[0]:v;
const name=(o:any)=>one(o.colleges)?.name||'School';
const money=(v:any)=>v==null||v===''||!Number.isFinite(Number(v))?'Not recorded':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(v));
const date=(v:any)=>v?String(v).slice(0,10):'Not recorded';
const known=(v:any)=>v==null||v===''?'Not recorded':String(v);
type Row={label:string;render:(o:any)=>ReactNode;emphasis?:boolean};
const row=(label:string,render:(o:any)=>ReactNode,emphasis=false):Row=>({label,render,emphasis});
const metric=(label:string,key:keyof ReturnType<typeof offerTotals>,emphasis=false)=>row(label,o=>money(offerTotals(o)[key]),emphasis);
const amount=(label:string,key:string)=>row(label,o=>money(o[key]));
function Coverage({value}:{value:number|null}){return value===null?<span>Not recorded</span>:<div><strong>{value.toFixed(1)}%</strong><div className="mt-1 rounded-full bg-slate-200 h-2 overflow-hidden"><div className="bg-green-600 h-2" style={{width:Math.min(100,Math.max(0,value))+'%'}}/></div></div>}
function Heading({offer,rank}:{offer:any;rank?:number}){const s=one(offer.colleges);return <div className="flex items-center gap-2 min-w-0"><CollegeLogo name={name(offer)} logoUrl={s?.logo_url} website={s?.website} size="md"/><div className="min-w-0"><p className="font-black break-words leading-tight">{name(offer)}</p>{rank!=null&&<p className="text-xs text-slate-500">Target #{rank}</p>}</div></div>}
function ComparisonTable({chosen,rows,ranks,showNotes}:{chosen:any[];rows:Row[];ranks:Record<string,number>;showNotes:boolean}){
 return <div className="overflow-x-auto rounded-lg border border-slate-200" tabIndex={0} aria-label="Scrollable offer comparison table"><table className="w-full min-w-[640px] table-fixed text-sm border-separate border-spacing-0"><thead><tr><th scope="col" className="sticky left-0 top-0 z-30 bg-slate-50 p-3 text-left border-b w-[25%]">Compare</th>{chosen.map(o=><th scope="col" key={o.id} className="sticky top-0 z-20 p-3 text-left bg-slate-50 border-b align-top"><Heading offer={o} rank={ranks[o.college_id]}/>{showNotes&&<Link href={'/colleges/'+o.college_id} className="mt-2 inline-flex items-center gap-1 text-xs text-red-700">View School Fit <ArrowUpRight size={12}/></Link>}</th>)}</tr></thead><tbody>{rows.map(({label,render,emphasis})=><tr key={label} className={emphasis?'bg-slate-50':''}><th scope="row" className={'sticky left-0 z-10 border-b border-slate-100 p-3 text-left align-top break-words '+(emphasis?'bg-slate-50 font-bold':'bg-white font-semibold')}>{label}</th>{chosen.map(o=><td key={o.id} className={'border-b border-slate-100 p-3 align-top whitespace-pre-wrap break-words '+(emphasis?'font-black text-base':'')}>{render(o)??'Not recorded'}</td>)}</tr>)}</tbody></table></div>
}
function CompareSection({title,children,initialOpen=false}:{title:string;children:ReactNode;initialOpen?:boolean}){
 const [open,setOpen]=useState(initialOpen),id=useId();
 return <section className="min-w-0 rounded-xl border border-slate-200 bg-white" data-offer-accordion-section>
  <h3><button type="button" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(v=>!v)} className={'flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-4 py-3 !text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-600 '+(open?'rounded-b-none border-b border-slate-200 bg-slate-50':'')}><span className="min-w-0 flex-1 text-left text-sm font-bold text-slate-900">{title}</span><ChevronDown size={17} aria-hidden="true" className={'shrink-0 text-slate-500 transition-transform motion-reduce:transition-none '+(open?'rotate-180':'')}/></button></h3>
  <div id={id} hidden={!open}><div className="min-w-0 px-3 py-4 sm:px-4">{children}</div></div>
 </section>
}
function Affordability({chosen}:{chosen:any[]}){
 const [budget,setBudget]=useState('18000'),[useLoan,setUseLoan]=useState(false),[loan,setLoan]=useState('5500');
 const valid=(s:string)=>s.trim()!==''&&Number.isFinite(Number(s))&&Number(s)>=0&&Number(s)<=10000000;
 const ready=valid(budget)&&(!useLoan||valid(loan));
 return <div className="space-y-3"><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold">Target annual family contribution ($)<input className="input w-full mt-1" type="number" min="0" max="10000000" step="100" value={budget} onChange={e=>setBudget(e.target.value)}/></label><div className="space-y-2"><label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={useLoan} onChange={e=>setUseLoan(e.target.checked)}/>Include hypothetical student loan</label>{useLoan&&<label className="text-sm font-semibold">Annual loan amount ($)<input className="input w-full mt-1" type="number" min="0" max="10000000" step="100" value={loan} onChange={e=>setLoan(e.target.value)}/></label>}</div></div>{!ready?<p role="alert" className="text-sm text-red-700">Enter valid nonnegative budget and loan amounts.</p>:chosen.map(o=>{const a=offerAffordability(o,Number(budget),useLoan?Number(loan):0);const pct=a.remaining===null?0:a.remaining===0?100:Math.min(100,Number(budget)/a.remaining*100);return <div key={o.id} className="space-y-1 border-t pt-3"><div className="flex flex-wrap justify-between gap-2 text-sm"><strong>{name(o)}</strong><strong className={a.gap!==null&&a.gap>0?'text-amber-800':'text-slate-800'}>{a.gap===null?'Insufficient cost information':a.gap>0?money(a.gap)+' annual funding gap':a.expensesKnown?'Within budget (estimate)':'Within recorded budget; expenses unknown'}</strong></div>{a.remaining!==null&&<><div className="h-3 flex rounded-full overflow-hidden bg-amber-500"><div className="bg-green-600" style={{width:pct+'%'}}/></div><p className="text-xs text-slate-600">Remaining after hypothetical financing: {money(a.remaining)}{!a.expensesKnown?' · Additional expenses unknown':''}</p></>}</div>})}<p className="text-xs text-slate-500">Budget inputs are temporary. Loans must be repaid; eligibility and limits vary.</p></div>
}
export default function OfferCompareGrid({offers,ranks={},showNotes=false,athleteId,parentView=false,additionalConsiderations=[]}:{offers:any[];ranks?:Record<string,number>;showNotes?:boolean;athleteId?:string;parentView?:boolean;additionalConsiderations?:{title:string;detail:string}[]}){
 const ordered=[...offers].sort((a,b)=>sortOffersByRank(a,b,ranks));
 const [selection,setSelection]=useState<string[]|null>(null);
 const [considerationsOpen,setConsiderationsOpen]=useState(false);
 const considerationsId=useId(),considerationsRef=useRef<HTMLDivElement>(null),considerationsButton=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(!considerationsOpen)return;function dismiss(e:PointerEvent){if(!considerationsRef.current?.contains(e.target as Node))setConsiderationsOpen(false)}function escape(e:KeyboardEvent){if(e.key==='Escape'){setConsiderationsOpen(false);considerationsButton.current?.focus()}}document.addEventListener('pointerdown',dismiss);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',escape)}},[considerationsOpen]);
 const selected=selection??ordered.slice(0,3).map(o=>o.id);
 const chosen=ordered.filter(o=>selected.includes(o.id)).slice(0,3);
 const warnings=[...offerSpecificConsiderations(chosen),...additionalConsiderations];
 const maxCost=Math.max(1,...chosen.map(o=>offerTotals(o).total??0));
 const groups:{title:string;rows:Row[]}[]=[
 {title:'Offer Overview',rows:[...(showNotes||Object.keys(ranks).length?[row('Target Ranking',o=>ranks[o.college_id]?'#'+ranks[o.college_id]:'Not ranked')]:[]),row('Offer Type',o=>offerTypeLabel(o.offer_type)),row('Offer Date',o=>date(o.offer_date)),row('Academic Year of Cost Estimate',o=>known(o.cost_year)),row('Decision Deadline',o=>o.deadline_kind==='none'?'No fixed deadline':date(o.decision_deadline)),row('Status',o=>offerStatusLabel(o.status))]},
 {title:'College Costs & Scholarships',rows:[amount('Tuition & fees','tuition_fees'),amount('Housing & meals','housing_meals'),amount('Other costs','other_costs'),metric('Annual Cost','total',true),amount('Academic scholarships','academic_aid'),amount('Athletic scholarships','athletic_aid'),amount('Other grants','other_grants'),metric('Scholarships & Grants','aid',true),row('Scholarship & Grant Coverage',o=><Coverage value={offerTotals(o).coverage}/>)]},
 {title:'Estimated Net Costs',rows:[metric('Annual Net Cost','net',true),metric('Estimated 4-Year Net Cost','fourYear',true),metric('Additional annual expenses','extra'),metric('Adjusted annual net cost','adjustedNet',true),metric('Adjusted 4-year net cost','adjustedFourYear',true)]},
 {title:'Additional Financial Resources',rows:[metric('Student loans','loans'),metric('Work-study','work'),metric('Balance after loans','afterLoans'),metric('Balance after loans and work-study','afterResources'),metric('School’s quoted balance','quoted'),row('Quoted balance explanation',o=>offerQuoteLabel(o.quote_basis))]},
 {title:'Scholarship Conditions & Renewal',rows:[row('Costs included / excluded',o=>known(o.cost_scope)),row('Conditional or potential aid',o=>known(o.aid_conditions)),row('Scholarship renewal',o=>known(o.renewal_terms))]},
 {title:'Athletic Opportunity & School Fit',rows:[row('Athletic opportunity / culture',o=>known(o.athletic_opportunity)),row('Academic and campus fit',o=>known(o.academic_notes)),...(athleteId?[row('School Fit (published school data)',o=><SchoolFitCompatibility athleteId={athleteId} school={one(o.colleges)} compact/>)]:[]),...(showNotes?[row('My Notes',o=>known(o.notes))]:[])]}
 ];
 return <section className="card p-4 sm:p-5 space-y-5 min-w-0"><div className="relative flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="font-black text-lg">Compare Offers Side-by-Side</h2><p className="text-sm text-slate-600 mt-1">Choose up to three recorded offers.</p></div>{(chosen.length>=2||additionalConsiderations.length>0)&&<div ref={considerationsRef} className="shrink-0"><button ref={considerationsButton} type="button" aria-label={'Comparison considerations ('+warnings.length+')'} aria-expanded={considerationsOpen} aria-controls={considerationsId} title="Comparison considerations" onClick={()=>setConsiderationsOpen(v=>!v)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-600"><Info size={16} aria-hidden="true"/><span className="hidden sm:inline">Considerations</span>{warnings.length>0&&<span className="rounded-full bg-slate-100 px-1.5 py-0.5 tabular-nums">{warnings.length}</span>}</button>{considerationsOpen&&<div id={considerationsId} role="region" aria-label="Comparison considerations" className="absolute right-0 top-full z-40 mt-2 w-full max-w-md rounded-xl border border-slate-200 bg-white p-4 shadow-xl"><h3 className="mb-3 text-sm font-black text-slate-900">Comparison Considerations ({warnings.length})</h3><div className="max-h-[50vh] overflow-y-auto space-y-3 text-xs leading-relaxed text-slate-600">{warnings.map((w,i)=><div key={i}><p className="font-semibold text-slate-900">{w.title}</p><p>{w.detail}</p></div>)}<div className="border-t pt-3"><p className="font-semibold text-slate-900">About these estimates</p><p>Amounts are user-recorded. Compare the same academic year and expense scope. Blank amounts are unknown, not zero. Four-year estimates assume unchanged costs and aid. Net costs exclude loans and work-study; adjusted estimates include recorded additional expenses.</p></div><div><p className="font-semibold text-slate-900">Cost breakdown and affordability</p><p>Cost bars use a common dollar scale and exclude additional expenses, loans and work-study. The calculator uses adjusted net cost when available, otherwise recorded net cost, excluding work-study. Budget inputs do not change offers. Loans are repayable financing, not aid; eligibility and limits vary. Financial-resource balances exclude additional expenses.</p></div></div></div>}</div>}</div><div className="flex flex-wrap gap-2">{ordered.map(o=><button key={o.id} type="button" aria-pressed={chosen.some(c=>c.id===o.id)} disabled={!chosen.some(c=>c.id===o.id)&&chosen.length>=3} className={'btn inline-flex items-center gap-1 '+(chosen.some(c=>c.id===o.id)?'btn-red':'')} onClick={()=>{setConsiderationsOpen(false);setSelection(chosen.some(c=>c.id===o.id)?chosen.filter(c=>c.id!==o.id).map(c=>c.id):[...chosen.map(c=>c.id),o.id])}}>{chosen.some(c=>c.id===o.id)&&<Check size={15} aria-hidden="true"/>}{name(o)}</button>)}</div>{chosen.length<2?<p className="text-sm text-slate-500">Select at least two offers to compare.</p>:<>
 <div className="space-y-2" aria-label="Offer comparison sections"><CompareSection title={parentView?"Offer Comparison":"Your Offer Comparison"} initialOpen><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{chosen.map(o=>{
 const t=offerTotals(o);
 return <article key={o.id} className="rounded-xl border p-3 min-w-0 flex flex-col gap-3 sm:grid sm:row-span-5 sm:[grid-template-rows:subgrid]">
  <div className="min-w-0 space-y-2">
   <Heading offer={o} rank={ranks[o.college_id]}/>
   <p className="text-xs text-slate-600">{offerTypeLabel(o.offer_type)} · {o.cost_year||'Cost year not recorded'}</p>
  </div>
  <div className="border-t border-slate-100 pt-3">
   <p className="text-xs text-slate-600">Annual Gross Cost</p>
   <p className="text-xl font-bold tabular-nums break-words">{money(t.total)}</p>
  </div>
  <div className="space-y-1.5">
   <p className="text-xs text-slate-600">Scholarships &amp; Grants</p>
   <p className="text-xl font-bold text-green-700 tabular-nums break-words">{t.aid!==null&&t.aid>0?'−':''}{money(t.aid)}</p>
   {t.coverage!==null?<div><p className="text-xs font-semibold text-green-700">{t.coverage.toFixed(1)}% covered</p><div className="mt-1 rounded-full bg-slate-200 h-2 overflow-hidden" role="img" aria-label={t.coverage.toFixed(1)+'% scholarship and grant coverage'}><div className="bg-green-600 h-2" style={{width:Math.min(100,Math.max(0,t.coverage))+'%'}}/></div></div>:<p className="text-xs text-slate-500">Coverage not recorded</p>}
  </div>
  <div className="rounded-lg bg-slate-50 p-3 space-y-2">
   <div><p className="text-xs text-slate-600">Annual Net Cost</p><p className="text-2xl font-black tabular-nums break-words">{money(t.net)}</p></div>
   <div><p className="text-xs text-slate-600">Estimated 4-Year Net Cost</p><p className="text-lg font-bold tabular-nums break-words">{money(t.fourYear)}</p></div>
  </div>
  <div className="border-t pt-3">
   <p className="text-xs text-slate-600">Additional expenses: {money(t.extra)}</p>
   {t.adjustedNet!==null&&<div className="mt-2 rounded-lg bg-slate-100 p-3 space-y-2">
    <div><p className="text-xs font-semibold text-slate-700">Adjusted Annual Net Cost</p><p className="text-xl font-bold tabular-nums break-words">{money(t.adjustedNet)}</p></div>
    <div><p className="text-xs text-slate-600">Adjusted 4-Year Net Cost</p><p className="text-lg font-bold tabular-nums break-words">{money(t.adjustedFourYear)}</p></div>
   </div>}
  </div>
 </article>})}</div></CompareSection>
 <CompareSection title="Annual Cost Breakdown"><div className="space-y-3"><div className="flex flex-wrap gap-4 text-xs"><span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-green-600"/>Scholarships & grants</span><span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-slate-500"/>Remaining cost</span></div>{chosen.map(o=>{const t=offerTotals(o);return <div key={o.id} className="space-y-1"><div className="flex justify-between gap-2 text-sm"><strong>{name(o)}</strong><strong>{money(t.total)}</strong></div>{t.total!==null&&t.total>0&&t.aid!==null&&t.aid<=t.total?<><div className="flex h-6 rounded overflow-hidden" style={{width:t.total/maxCost*100+'%'}}><div className="bg-green-600" style={{width:t.aid/t.total*100+'%'}}/><div className="bg-slate-500 flex-1"/></div><div className="flex flex-wrap gap-x-4 text-xs text-slate-600"><span>Aid: {money(t.aid)}</span><span>Remaining: {money(t.net)}</span></div></>:<p className="text-xs text-slate-500">Breakdown unavailable; confirm total and aid.</p>}</div>})}</div></CompareSection>
 <CompareSection title="Affordability Calculator"><Affordability chosen={chosen}/></CompareSection>
 {groups.map(g=><CompareSection key={g.title} title={g.title}><ComparisonTable chosen={chosen} rows={g.rows} ranks={ranks} showNotes={showNotes}/>{g.title==='Additional Financial Resources'&&<p className="mt-2 text-xs text-slate-500">Loans and work-study are not scholarships.</p>}</CompareSection>)}</div>
</>}</section>
}
