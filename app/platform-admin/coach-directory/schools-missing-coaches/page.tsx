'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {ExternalLink,Plus,CheckCircle2} from 'lucide-react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import AddCollegeCoachModal from '@/components/AddCollegeCoachModal';

type School={id:string;name:string;division:string;state:string|null;website:string|null;activeCoachCount:number;coverage:'missing'|'review'|'held';pipelineStatus:string;issue:string|null;staffUrl:string|null;softballUrl:string|null;athleticsUrl:string|null};
const divisions=[['NCAA D1','D1'],['NCAA D2','D2'],['NCAA D3','D3'],['NAIA','NAIA'],['JC','JUCO']];
const PAGE_SIZE=25;
function safeLink(value:string|null){try{const u=new URL(value||'');return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.href:null}catch{return null}}
const statusLabels:Record<string,string>={review:'Needs review',blocked:'Blocked',pending:'Queued',processing:'Processing',imported:'Imported',not_queued:'Not queued'};
export default function SchoolsMissingCoaches(){
 const [rows,setRows]=useState<School[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const [division,setDivision]=useState('all'),[state,setState]=useState('all'),[coverage,setCoverage]=useState('missing'),[source,setSource]=useState('all'),[query,setQuery]=useState(''),[page,setPage]=useState(1);
 const [adding,setAdding]=useState<School|null>(null),[message,setMessage]=useState('');
 useEffect(()=>{const ac=new AbortController();setLoading(true);setError('');
  void fetch('/api/platform/coach-directory/schools-missing-coaches',{cache:'no-store',signal:ac.signal}).then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error||'Could not load schools');if(!ac.signal.aborted)setRows(j.schools||[])}).catch(e=>{if(!ac.signal.aborted){setRows([]);setError(e.message)}}).finally(()=>{if(!ac.signal.aborted)setLoading(false)});
  return()=>ac.abort();
 },[revision]);
 const divisionRows=rows.filter(s=>division==='all'||s.division===division);
 const counts={missing:divisionRows.filter(s=>s.coverage==='missing').length,review:divisionRows.filter(s=>s.coverage==='review').length,held:divisionRows.filter(s=>s.coverage==='held').length};
 const states=[...new Set(divisionRows.map(s=>s.state).filter((s):s is string=>Boolean(s)))].sort();
 const filtered=divisionRows.filter(s=>(coverage==='all'?s.coverage!=='held':s.coverage===coverage)&&(state==='all'||s.state===state)&&s.name.toLowerCase().includes(query.trim().toLowerCase())&&(source==='all'||(source==='staff'?Boolean(safeLink(s.staffUrl)):!safeLink(s.staffUrl))));
 const maxPage=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE)),currentPage=Math.min(page,maxPage);
 const shown=filtered.slice((currentPage-1)*PAGE_SIZE,currentPage*PAGE_SIZE);
 function selectCoverage(value:string){setCoverage(value);setPage(1)}
 function clear(){setDivision('all');setState('all');setCoverage('missing');setSource('all');setQuery('');setPage(1)}
 return <AppShell><main className="mx-auto max-w-[1400px] px-5 py-6 md:px-8">
  <PageHeader eyebrow="PLATFORM ADMIN" title="Coach Directory" subtitle="Manage official college coaching records across all divisions."/>
  <nav aria-label="Coach Directory views" className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-b border-slate-200 text-sm font-bold">
   <Link className="px-1 pb-3 text-slate-600 hover:text-red-700" href="/platform-admin/coach-directory">All coaches</Link>
   <Link className="px-1 pb-3 text-slate-600 hover:text-red-700" href="/platform-admin/coach-directory/missing-emails">Missing emails</Link>
   <span aria-current="page" className="border-b-2 border-red-600 px-1 pb-3 text-red-700">Schools missing coaches</span>
  </nav>
  <div className="mt-6 flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-black">Schools missing coaches</h2><p className="mt-1 text-sm text-slate-600">Find schools with no active coaches, or existing staff still awaiting review.</p></div><div className="flex gap-2"><Link className="btn" href="/platform-admin/college-staff-intelligence">Pipeline Status</Link><button className="btn" disabled={loading} onClick={()=>setRevision(v=>v+1)}>Refresh</button></div></div>
  {message&&<p role="status" className="mt-4 flex items-center gap-2 rounded-lg bg-green-50 px-4 py-3 text-sm font-semibold text-green-800"><CheckCircle2 size={17}/>{message}. Staff completeness is reviewed separately.</p>}
  <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">{([['missing','No active coaches'],['review','Existing staff, review pending'],['held','Program holds / excluded']] as const).map(([key,label])=><button key={key} type="button" aria-pressed={coverage===key} onClick={()=>selectCoverage(key)} className={'rounded-xl border p-4 text-left '+(coverage===key?'border-red-400 bg-red-50':'border-slate-200 bg-white hover:bg-slate-50')}><span className="block text-2xl font-black tabular-nums">{loading||error?'—':counts[key].toLocaleString()}</span><span className="text-sm font-semibold text-slate-700">{label}</span></button>)}</div>
  <section className="card mt-4 p-4" aria-label="School filters">
   <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
    <label className="text-xs font-semibold">School<input className="input mt-1 w-full" placeholder="Search school name" value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}}/></label>
    <label className="text-xs font-semibold">Division<select className="input mt-1 w-full" value={division} onChange={e=>{setDivision(e.target.value);setState('all');setPage(1)}}><option value="all">All divisions</option>{divisions.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="text-xs font-semibold">State<select className="input mt-1 w-full" value={state} onChange={e=>{setState(e.target.value);setPage(1)}}><option value="all">All states</option>{states.map(s=><option key={s}>{s}</option>)}</select></label>
    <label className="text-xs font-semibold">Staff coverage<select className="input mt-1 w-full" value={coverage} onChange={e=>selectCoverage(e.target.value)}><option value="missing">No active coaches</option><option value="review">Existing staff, review pending</option><option value="all">All schools needing attention</option><option value="held">Program holds / excluded</option></select></label>
    <label className="text-xs font-semibold">Staff source<select className="input mt-1 w-full" value={source} onChange={e=>{setSource(e.target.value);setPage(1)}}><option value="all">All sources</option><option value="staff">Staff page available</option><option value="missing">Staff page missing</option></select></label>
   </div>
   <div className="mt-3 flex items-center justify-between gap-3"><span className="text-sm text-slate-600">{loading?'Loading…':error?'Coverage unavailable':filtered.length.toLocaleString()+' schools match'}</span><button type="button" className="btn" onClick={clear}>Clear filters</button></div>
  </section>
  {coverage==='held'&&<p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">These schools require a program-status decision in Pipeline Status before adding coaches.</p>}
  {error&&<p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
  <section className="card mt-4 overflow-x-auto" aria-label="School coverage results">
   <table className="w-full min-w-[800px] text-left text-sm"><thead className="border-b bg-slate-50 text-xs text-slate-600"><tr><th className="px-4 py-3">School</th><th className="px-4 py-3">Division</th><th className="px-4 py-3">Active coaches</th><th className="px-4 py-3">Pipeline status</th><th className="px-4 py-3">Research</th><th className="px-4 py-3 text-right">Action</th></tr></thead>
    <tbody className="divide-y">{!loading&&!error&&shown.map(s=>{
     const staff=safeLink(s.staffUrl),softball=safeLink(s.softballUrl),athletics=safeLink(s.athleticsUrl)||safeLink(s.website);
     const search='https://www.google.com/search?q='+encodeURIComponent(s.name+' softball coaching staff');
     return <tr key={s.id} className="align-middle hover:bg-slate-50"><td className="px-4 py-3"><strong>{s.name}</strong>{s.state&&<div className="mt-1 text-xs text-slate-600">{s.state}</div>}</td><td className="px-4 py-3 text-xs font-semibold">{divisions.find(([v])=>v===s.division)?.[1]||s.division}</td><td className="px-4 py-3"><span className={'font-bold '+(s.activeCoachCount===0?'text-red-700':'text-slate-800')}>{s.activeCoachCount}</span></td><td className="max-w-[260px] px-4 py-3"><span className="text-xs font-semibold">{s.coverage==='held'?'Program hold / excluded':statusLabels[s.pipelineStatus]||s.pipelineStatus}</span>{s.issue&&<div className="mt-1 break-words text-xs text-slate-600">{s.issue}</div>}</td><td className="px-4 py-3"><div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold">{staff&&<Research href={staff}>Staff page</Research>}{softball&&softball!==staff&&<Research href={softball}>Softball</Research>}{athletics&&athletics!==staff&&athletics!==softball&&<Research href={athletics}>School / athletics</Research>}<Research href={search}>Search web</Research></div></td><td className="px-4 py-3 text-right">{s.coverage!=='held'&&<button type="button" className="btn btn-red whitespace-nowrap" onClick={()=>{setMessage('');setAdding(s)}}><Plus size={15}/>Add coach</button>}{s.coverage==='held'&&<Link className="text-xs font-semibold underline" href="/platform-admin/college-staff-intelligence">Review hold</Link>}</td></tr>
    })}</tbody>
   </table>
   {loading&&<p className="p-6 text-sm">Loading schools…</p>}
   {!loading&&!error&&!shown.length&&<p className="p-6 text-sm text-slate-600">No schools match these filters.</p>}
  </section>
  {!error&&!loading&&<div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600"><span>Showing {filtered.length?(currentPage-1)*PAGE_SIZE+1:0}–{Math.min(currentPage*PAGE_SIZE,filtered.length)} of {filtered.length.toLocaleString()}</span><div className="flex items-center gap-2"><button className="btn" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}>Previous</button><span>Page {currentPage} of {maxPage}</span><button className="btn" disabled={currentPage>=maxPage} onClick={()=>setPage(currentPage+1)}>Next</button></div></div>}
  {adding&&<AddCollegeCoachModal school={adding} onClose={()=>setAdding(null)} onAdded={msg=>{setAdding(null);setMessage(msg);setRevision(v=>v+1)}}/>}
 </main></AppShell>
}
function Research({href,children}:{href:string;children:React.ReactNode}){return <a className="inline-flex items-center gap-1 text-blue-700 underline" href={href} target="_blank" rel="noopener noreferrer">{children}<ExternalLink size={12}/></a>}
