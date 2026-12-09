'use client';
import Link from 'next/link';
import {useId,useMemo,useState} from 'react';
import {ArrowUpRight,ChevronDown,Search,SlidersHorizontal,Users,X} from 'lucide-react';
import {CollegeLogo} from '@/components/RebelsRecruitUI';
import RecruitingStagePill from '@/components/RecruitingStagePill';
import {RECRUITING_JOURNEY,normalizeJourneyStage} from '@/lib/recruiting-journey';
import {headCoachFirst} from '@/lib/parent-recruiting';
const one=(v:any)=>Array.isArray(v)?v[0]:v;
const schoolId=(r:any)=>r.college_id||one(r.colleges)?.id;
const coachName=(r:any)=>{const c=one(r.college_coaches);return [c?.first_name,c?.last_name].filter(Boolean).join(' ')||'Coach'};
const date=(d?:string)=>d?new Date(String(d).slice(0,10)+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'None yet';
const divisions=[['all','All divisions'],['d1','NCAA DI'],['d2','NCAA DII'],['d3','NCAA DIII'],['naia','NAIA'],['juco','JUCO']];
function divisionKey(v:any){const d=String(v||'').toLowerCase().replace(/[^a-z0-9]/g,'');if(d.includes('d3')||d.includes('division3')||d.endsWith('divisioniii'))return 'd3';if(d.includes('d2')||d.includes('division2')||d.endsWith('divisionii'))return 'd2';if(d.includes('d1')||d.includes('division1')||d.endsWith('divisioni'))return 'd1';if(d.includes('naia'))return 'naia';if(d.includes('juco')||d.includes('njcaa')||d==='jc')return 'juco';return ''}
const stale=(d?:string)=>!d||Date.now()-new Date(String(d).slice(0,10)+'T12:00:00').getTime()>30*86400000;
export default function ParentConnectionsList({schools,coaches,ranks,view,hrefFor}:{schools:any[];coaches:any[];ranks:Record<string,number>;view:'schools'|'coaches';hrefFor:(href:string)=>string}){
 const [search,setSearch]=useState(''),[division,setDivision]=useState('all'),[stage,setStage]=useState('all'),[needs,setNeeds]=useState(false),[filters,setFilters]=useState(false),[sort,setSort]=useState(Object.keys(ranks).length?'rank':'school'),[expanded,setExpanded]=useState<Record<string,boolean>>({});const filterId=useId();
 const q=search.trim().toLowerCase(),filterCount=Number(division!=='all')+Number(stage!=='all')+Number(needs);
 const bySchool=useMemo(()=>{const result:Record<string,any[]>={};for(const r of coaches)if(!r.archived_at&&schoolId(r))(result[schoolId(r)]||=[]).push(r);for(const rows of Object.values(result))rows.sort(headCoachFirst);return result},[coaches]);
 const schoolMap=useMemo(()=>new Map(schools.filter(r=>!r.archived_at).map(r=>[schoolId(r),r])),[schools]);
 const last=(id:string)=>(bySchool[id]||[]).map(r=>r.last_contact_date).filter(Boolean).sort().pop();
 const matchesSchool=(r:any)=>{const x=one(r?.colleges)||{};return (division==='all'||divisionKey(x.division)===division)&&(stage==='all'||!!r&&normalizeJourneyStage(r.status)===stage)};
 const schoolText=(r:any)=>{const x=one(r.colleges)||{};return [x.name,x.division,x.city,x.state,x.conference,normalizeJourneyStage(r.status)].join(' ')};
 const coachText=(r:any)=>{const x=one(r.college_coaches)||{};return [coachName(r),x.title,x.email,one(r.colleges)?.name].join(' ')};
 const rank=(id:string)=>ranks[id]??Number.MAX_SAFE_INTEGER;
 const schoolRows=schools.filter(r=>!r.archived_at&&matchesSchool(r)&&(!needs||stale(last(schoolId(r))))&&(!q||(schoolText(r)+' '+(bySchool[schoolId(r)]||[]).map(coachText).join(' ')).toLowerCase().includes(q))).sort((a,b)=>{
  const ai=schoolId(a),bi=schoolId(b),ax=one(a.colleges)||{},bx=one(b.colleges)||{},name=String(ax.name||'').localeCompare(String(bx.name||''));
  if(sort==='rank')return rank(ai)-rank(bi)||name;
  if(sort==='recent')return String(last(bi)||'').localeCompare(String(last(ai)||''))||name;
  if(sort==='strength')return (bySchool[bi]||[]).filter(c=>c.last_contact_date).length-(bySchool[ai]||[]).filter(c=>c.last_contact_date).length||name;
  if(sort==='division')return divisionKey(ax.division).localeCompare(divisionKey(bx.division))||name;
  if(sort==='journey')return RECRUITING_JOURNEY.indexOf(normalizeJourneyStage(b.status))-RECRUITING_JOURNEY.indexOf(normalizeJourneyStage(a.status))||name;
  return name;
 });
 const coachRows=coaches.filter(r=>{const school=schoolMap.get(schoolId(r));return !r.archived_at&&matchesSchool(school)&&(!needs||stale(r.last_contact_date))&&(!q||(coachText(r)+' '+(school?schoolText(school):'')).toLowerCase().includes(q))}).sort((a,b)=>{
  if(sort==='recent')return String(b.last_contact_date||'').localeCompare(String(a.last_contact_date||''))||coachName(a).localeCompare(coachName(b));
  if(sort==='coach')return coachName(a).localeCompare(coachName(b));
  if(sort==='rank')return rank(schoolId(a))-rank(schoolId(b))||String(one(a.colleges)?.name||'').localeCompare(String(one(b.colleges)?.name||''))||headCoachFirst(a,b);
  if(sort==='strength')return Number(!!b.last_contact_date)-Number(!!a.last_contact_date)||coachName(a).localeCompare(coachName(b));
  if(sort==='division')return divisionKey(one(schoolMap.get(schoolId(a))?.colleges)?.division).localeCompare(divisionKey(one(schoolMap.get(schoolId(b))?.colleges)?.division))||coachName(a).localeCompare(coachName(b));
  if(sort==='journey')return RECRUITING_JOURNEY.indexOf(normalizeJourneyStage(schoolMap.get(schoolId(b))?.status))-RECRUITING_JOURNEY.indexOf(normalizeJourneyStage(schoolMap.get(schoolId(a))?.status))||coachName(a).localeCompare(coachName(b));
  return String(one(a.colleges)?.name||'').localeCompare(String(one(b.colleges)?.name||''))||headCoachFirst(a,b)
 });
 const reset=()=>{setDivision('all');setStage('all');setNeeds(false);setSearch('')};
 const count=view==='schools'?schoolRows.length:coachRows.length;
 const renderCoach=(r:any,nested=false)=>{const c=one(r.college_coaches),school=one(r.colleges),relationship=schoolMap.get(schoolId(r)),schoolInfo=one(relationship?.colleges)||school,name=coachName(r),id=c?.id;return <div key={r.id} className={'flex flex-wrap sm:flex-nowrap items-center gap-2.5 min-w-0 '+(nested?'px-2 py-2':'px-3 py-2.5 sm:px-4')}>
  <CollegeLogo name={schoolInfo?.name||'School'} logoUrl={schoolInfo?.logo_url} website={schoolInfo?.website} size="md"/>
  <div className="min-w-0 flex-1">{id?<Link href={hrefFor('/coaches/'+id)} className="font-bold text-sm hover:text-red-700 hover:underline break-words">{name}</Link>:<span className="font-bold text-sm">{name}</span>}<div className="text-xs text-slate-500 break-words">{[!nested&&school?.name,c?.title||'Softball Coach'].filter(Boolean).join(' · ')}</div></div>
  {!nested&&<div data-coach-stage-column className="shrink-0 sm:w-[108px] flex sm:justify-end">{relationship&&<RecruitingStagePill stage={relationship.status}/>}</div>}
  <div data-coach-contact-column className="ml-auto shrink-0 text-right sm:w-[144px]"><div className={'text-xs font-semibold '+(r.last_contact_date?'text-green-700':'text-slate-500')}>{r.last_contact_date?'Contacted':'No recorded contact'}</div>{r.last_contact_date&&<div className="text-xs text-slate-500">{date(r.last_contact_date)}</div>}</div>
  <div className="w-[27px] shrink-0">{id&&<Link href={hrefFor('/coaches/'+id)} aria-label={'View '+name} className="inline-flex rounded p-1.5 text-slate-500 hover:text-red-700"><ArrowUpRight size={15}/></Link>}</div>
 </div>};
 return <div data-parent-compact-connections className="space-y-2">
  <div className="flex flex-wrap items-center gap-2"><div className="flex flex-1 min-w-[180px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3"><Search size={17} className="text-slate-500 shrink-0"/><input aria-label={view==='schools'?'Search schools or coaches':'Search coaches or schools'} value={search} onChange={e=>setSearch(e.target.value)} className="w-full min-w-0 py-2.5 bg-transparent outline-none text-sm" placeholder={view==='schools'?'Search schools or coaches':'Search coaches or schools'}/>{search&&<button type="button" aria-label="Clear search" onClick={()=>setSearch('')} className="p-1"><X size={15}/></button>}</div>
  <button type="button" aria-expanded={filters} aria-controls={filterId} className={'btn !min-h-10 '+(filterCount?'!border-red-300 !text-red-700':'')} onClick={()=>setFilters(v=>!v)}><SlidersHorizontal size={16}/>Filters{filterCount?' ('+filterCount+')':''}</button>
  <label className="sr-only" htmlFor={filterId+'-sort'}>Sort relationships</label><select id={filterId+'-sort'} value={sort} onChange={e=>setSort(e.target.value)} className="input !w-auto !min-h-10 text-sm font-semibold"><option value="rank" disabled={!Object.keys(ranks).length}>Athlete Ranking</option><option value="recent">Recent Activity</option><option value="strength">Relationship Strength</option><option value="division">Division</option><option value="school">School A–Z</option>{view==='coaches'&&<option value="coach">Coach A–Z</option>}<option value="journey">Journey Stage</option></select></div>
  {filters&&<div id={filterId} className="flex flex-wrap items-end gap-3 rounded-lg border bg-white p-3"><label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">Division<select value={division} onChange={e=>setDivision(e.target.value)} className="input !w-auto text-sm">{divisions.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">Recruiting Stage<select value={stage} onChange={e=>setStage(e.target.value)} className="input !w-auto text-sm"><option value="all">All stages</option>{RECRUITING_JOURNEY.map(v=><option key={v}>{v}</option>)}</select></label><label className="flex items-center gap-2 text-sm py-2"><input type="checkbox" checked={needs} onChange={e=>setNeeds(e.target.checked)}/>Needs Contact</label><button type="button" onClick={reset} className="btn !min-h-9 ml-auto">Clear filters</button></div>}
  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 px-1"><span role="status">{count} {view==='schools'?'school':'coach'} {count===1?'relationship':'relationships'}{filterCount||q?' matching':''}</span>{view==='schools'&&count>0&&<div className="flex gap-3"><button type="button" className="font-semibold hover:underline" onClick={()=>setExpanded(Object.fromEntries(schoolRows.map(r=>[r.id,true])))}>Expand all</button><button type="button" className="font-semibold hover:underline" onClick={()=>setExpanded({})}>Collapse all</button></div>}</div>
  <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">{!count?<div className="p-6 text-sm text-center text-slate-500">{q||filterCount?'No matching relationships.':'No active relationships yet.'}{(q||filterCount>0)&&<button type="button" onClick={reset} className="ml-2 text-red-700 font-semibold">Clear filters</button>}</div>:view==='coaches'?coachRows.map(r=>renderCoach(r)):schoolRows.map(r=>{
   const id=schoolId(r),x=one(r.colleges)||{},staff=bySchool[id]||[],open=!!expanded[r.id],detailsId='parent-school-coaches-'+r.id,contact=last(id);
   return <div key={r.id}><div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 px-3 py-2 sm:px-4 hover:bg-slate-50/70">
    <span className="w-6 shrink-0 text-xs font-bold text-slate-500">{ranks[id]?'#'+ranks[id]:'—'}</span><CollegeLogo name={x.name||'School'} logoUrl={x.logo_url} website={x.website} size="md"/>
    <div className="min-w-0 flex-1">{id?<Link href={hrefFor('/colleges/'+id)} className="text-sm font-bold hover:text-red-700 hover:underline underline-offset-2 focus-visible:underline break-words">{x.name||'School'}</Link>:<span className="font-bold text-sm">{x.name||'School'}</span>}<div className="text-xs text-slate-500 break-words">{[x.division,[x.city,x.state].filter(Boolean).join(', '),x.conference].filter(Boolean).join(' · ')}</div></div>
    <div className="hidden lg:block text-xs text-slate-500 w-[112px] shrink-0"><span className="block text-[11px]">Last contact</span>{date(contact)}</div>
    <div className="shrink-0 sm:w-[104px] flex sm:justify-end"><RecruitingStagePill stage={r.status}/></div>
    <button type="button" aria-expanded={open} aria-controls={detailsId} aria-label={(open?'Hide':'View')+' coaches for '+(x.name||'school')} onClick={()=>setExpanded(v=>({...v,[r.id]:!open}))} className="flex items-center justify-end gap-1.5 rounded-lg px-2 py-2 min-h-9 shrink-0 text-xs font-bold text-slate-700 hover:bg-slate-100 focus-visible:outline focus-visible:outline-red-600"><Users size={15}/>{staff.length}<ChevronDown size={15} className={open?'rotate-180':''}/></button>
   </div><div id={detailsId} hidden={!open} className="bg-slate-50 px-3 sm:px-9 py-2 border-t border-slate-100"><div className="flex justify-between gap-2 text-xs text-slate-500 px-2 py-1"><span className="font-semibold">Coach relationships ({staff.length})</span><span>Last contact: {date(contact)}</span></div>{staff.length?<div className="divide-y divide-slate-200">{staff.map(c=>renderCoach(c,true))}</div>:<p className="text-xs text-slate-500 px-2 py-2">No saved coach relationships.</p>}</div></div>
  })}</div>
 </div>
}
