'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {ExternalLink,Mail,Search,X,CheckCircle2} from 'lucide-react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';

type School={id:string;name:string;division:string|null};
type Coach={id:string;first_name:string;last_name:string;title:string|null;role_category:string|null;updated_at:string;official_source_url:string|null;official_bio_url:string|null;colleges:School|null};
const endpoint='/api/platform/coach-directory';
const divisions=[['NCAA D1','D1'],['NCAA D2','D2'],['NCAA D3','D3'],['NAIA','NAIA'],['JC','JUCO']];
const roles=[['head_coach','Head Coach'],['associate_head_coach','Associate Head Coach'],['assistant_coach','Assistant Coach'],['recruiting_coordinator','Recruiting Coordinator'],['pitching_coach','Pitching Coach'],['hitting_coach','Hitting Coach'],['graduate_assistant','Graduate Assistant'],['volunteer_assistant','Volunteer Assistant'],['other_coaching_staff','Other Coaching Staff']];
function safeLink(value:string|null|undefined){try{const u=new URL(value||'');return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.href:null}catch{return null}}
export default function MissingEmailsPage(){
 const [schools,setSchools]=useState<School[]>([]);
 const [rows,setRows]=useState<Coach[]>([]),[total,setTotal]=useState(0),[page,setPage]=useState(1),[pageSize,setPageSize]=useState(25);
 const [query,setQuery]=useState(''),[q,setQ]=useState(''),[division,setDivision]=useState('all'),[college,setCollege]=useState('all'),[role,setRole]=useState('all'),[source,setSource]=useState('all'),[sort,setSort]=useState('az');
 const [loading,setLoading]=useState(true),[loadError,setLoadError]=useState(''),[optionsError,setOptionsError]=useState(''),[revision,setRevision]=useState(0);
 const [editing,setEditing]=useState<Coach|null>(null),[email,setEmail]=useState(''),[evidence,setEvidence]=useState(''),[confirmed,setConfirmed]=useState(false),[saving,setSaving]=useState(false),[saveError,setSaveError]=useState(''),[message,setMessage]=useState('');
 useEffect(()=>{const ac=new AbortController();void fetch(endpoint+'?mode=filters',{cache:'no-store',signal:ac.signal}).then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error||'Could not load schools');setSchools(j.schools||[])}).catch(e=>{if(!ac.signal.aborted)setOptionsError(e.message)});return()=>ac.abort()},[]);
 useEffect(()=>{const ac=new AbortController();setLoading(true);setLoadError('');
  const params=new URLSearchParams({mode:'missing_email',q,division,college,role,source,sort,page:String(page)});
  void fetch(endpoint+'?'+params,{cache:'no-store',signal:ac.signal}).then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error||'Could not load missing emails');if(ac.signal.aborted)return;const maxPage=Math.max(1,j.totalPages||1);if(page>maxPage){setPage(maxPage);return}setRows(j.coaches||[]);setTotal(j.total||0);setPageSize(j.pageSize||25)}).catch(e=>{if(!ac.signal.aborted){setRows([]);setTotal(0);setLoadError(e.message)}}).finally(()=>{if(!ac.signal.aborted)setLoading(false)});
  return()=>ac.abort();
 },[q,division,college,role,source,sort,page,revision]);
 function open(coach:Coach){setEditing(coach);setEmail('');setEvidence(safeLink(coach.official_bio_url)||safeLink(coach.official_source_url)||'');setConfirmed(false);setSaveError('');setMessage('')}
 function clear(){setQuery('');setQ('');setDivision('all');setCollege('all');setRole('all');setSource('all');setSort('az');setPage(1);setRevision(v=>v+1)}
 async function save(e:React.FormEvent){
  e.preventDefault();if(!editing||saving||!confirmed)return;
  setSaving(true);setSaveError('');
  try{
   const r=await fetch(endpoint,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'add_missing_email',id:editing.id,email:email.trim(),evidence_url:evidence.trim(),confirmed_official:confirmed,expected_updated_at:editing.updated_at})});
   const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Could not save email');
   setMessage('Email saved for '+editing.first_name+' '+editing.last_name+'.');setEditing(null);setRevision(v=>v+1);
  }catch(e){setSaveError(e instanceof Error?e.message:'Could not save email')}
  finally{setSaving(false)}
 }
 const filtersDisabled=saving||Boolean(editing);
 return <AppShell><main className="mx-auto max-w-[1400px] px-5 py-6 md:px-8">
  <PageHeader eyebrow="PLATFORM ADMIN" title="Coach Directory" subtitle="Manage official college coaching records across all divisions."/>
  <nav aria-label="Coach Directory views" className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-b border-slate-200 text-sm font-bold"><Link className="px-1 pb-3 text-slate-600 hover:text-red-700" href="/platform-admin/coach-directory">All coaches</Link><span aria-current="page" className="border-b-2 border-red-600 px-1 pb-3 text-red-700">Missing emails</span><Link className="px-1 pb-3 text-slate-600 hover:text-red-700" href="/platform-admin/coach-directory/schools-missing-coaches">Schools missing coaches</Link></nav>
  <div className="mt-6 flex flex-wrap items-start justify-between gap-3">
   <div><h2 className="text-xl font-black">Coaches missing emails</h2><p className="mt-1 text-sm text-slate-600">Add verified email addresses for active coaches already in the directory. Saved coaches automatically leave this list.</p></div>
   <button type="button" className="btn" disabled={filtersDisabled||loading} onClick={()=>setRevision(v=>v+1)}>Refresh</button>
  </div>
  {message&&<p role="status" className="mt-4 flex items-center gap-2 rounded-lg bg-green-50 px-4 py-3 text-sm font-semibold text-green-800"><CheckCircle2 size={17}/>{message}</p>}
  {optionsError&&<p role="alert" className="mt-4 text-sm text-red-700">{optionsError}</p>}
  <section className="card mt-4 p-4" aria-label="Filter missing emails">
   <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setPage(1);setQ(query.trim());setRevision(v=>v+1)}}>
    <input className="input min-w-[200px] flex-1" aria-label="Search coach name or title" placeholder="Search coach name or title" value={query} disabled={filtersDisabled} onChange={e=>setQuery(e.target.value)}/>
    <button className="btn btn-red" disabled={filtersDisabled} type="submit"><Search size={16}/>Search</button>
   </form>
   <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
    <label className="text-xs font-semibold">Division<select className="input mt-1 w-full" disabled={filtersDisabled} value={division} onChange={e=>{setDivision(e.target.value);setCollege('all');setPage(1)}}><option value="all">All divisions</option>{divisions.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="text-xs font-semibold">School<select className="input mt-1 w-full" disabled={filtersDisabled} value={college} onChange={e=>{setCollege(e.target.value);setPage(1)}}><option value="all">All schools</option>{schools.filter(s=>division==='all'||s.division===division).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    <label className="text-xs font-semibold">Coaching role<select className="input mt-1 w-full" disabled={filtersDisabled} value={role} onChange={e=>{setRole(e.target.value);setPage(1)}}><option value="all">All roles</option>{roles.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="text-xs font-semibold">Official source<select className="input mt-1 w-full" disabled={filtersDisabled} value={source} onChange={e=>{setSource(e.target.value);setPage(1)}}><option value="all">All sources</option><option value="official">Source available</option><option value="missing">Source missing</option></select></label>
    <label className="text-xs font-semibold">Sort<select className="input mt-1 w-full" disabled={filtersDisabled} value={sort} onChange={e=>{setSort(e.target.value);setPage(1)}}><option value="az">Last name A–Z</option><option value="za">Last name Z–A</option></select></label>
   </div>
   <div className="mt-3 flex items-center justify-between gap-3"><span className="text-sm text-slate-600">{loading?'Loading…':total.toLocaleString()+' coaches need an email'}</span><button type="button" className="btn" disabled={filtersDisabled} onClick={clear}>Clear filters</button></div>
  </section>
  {loadError&&<p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{loadError}</p>}
  <section className="card mt-4 overflow-x-auto" aria-label="Coaches missing emails">
   <table className="w-full min-w-[790px] text-sm"><thead className="border-b bg-slate-50 text-left text-xs text-slate-600"><tr><th className="px-4 py-3">Coach</th><th className="px-4 py-3">School</th><th className="px-4 py-3">Division</th><th className="px-4 py-3">Research</th><th className="px-4 py-3 text-right">Email</th></tr></thead>
    <tbody className="divide-y">{!loading&&rows.map(coach=>{
     const bio=safeLink(coach.official_bio_url),official=safeLink(coach.official_source_url);
     const name=coach.first_name+' '+coach.last_name,selected=editing?.id===coach.id;
     return <CoachRow key={coach.id} coach={coach} name={name} selected={selected} bio={bio} official={official} disabled={filtersDisabled} onOpen={()=>open(coach)}>{selected&&<form onSubmit={save} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Add email for {name}</h3><button aria-label="Cancel email entry" type="button" className="rounded p-1.5 hover:bg-slate-200" disabled={saving} onClick={()=>setEditing(null)}><X size={17}/></button></div>
      <div className="grid gap-3 md:grid-cols-2"><label className="text-xs font-bold">Coach email<input autoFocus type="email" required maxLength={254} className="input mt-1 w-full" disabled={saving} placeholder="coach@college.edu" value={email} onChange={e=>setEmail(e.target.value)}/></label><label className="text-xs font-bold">Official evidence URL<input type="url" required maxLength={1500} className="input mt-1 w-full" disabled={saving} placeholder="https://school.edu/..." value={evidence} onChange={e=>{setEvidence(e.target.value);setConfirmed(false)}}/></label></div>
      <label className="flex items-start gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={confirmed} disabled={saving} onChange={e=>setConfirmed(e.target.checked)}/>I confirmed this coach's email on the official school or athletics source above.</label>
      {saveError&&<p role="alert" className="text-sm font-semibold text-red-700">{saveError}</p>}
      <div className="flex justify-end gap-2"><button type="button" className="btn" disabled={saving} onClick={()=>setEditing(null)}>Cancel</button><button type="submit" className="btn btn-red" disabled={saving||!confirmed||!email.trim()||!evidence.trim()}>{saving?'Saving…':'Save email'}</button></div>
     </form>}</CoachRow>
    })}</tbody>
   </table>
   {loading&&<div className="p-6 text-sm">Loading coaches…</div>}
   {!loading&&!loadError&&!rows.length&&<div className="p-6 text-sm text-slate-600">No active coaches are missing an email with these filters.</div>}
  </section>
  {!loadError&&<div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600"><span>Showing {total?(page-1)*pageSize+1:0}–{Math.min(page*pageSize,total)} of {total.toLocaleString()}</span><div className="flex items-center gap-2"><button type="button" className="btn" disabled={loading||filtersDisabled||page<=1} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page} of {Math.max(1,Math.ceil(total/pageSize))}</span><button type="button" className="btn" disabled={loading||filtersDisabled||page*pageSize>=total} onClick={()=>setPage(p=>p+1)}>Next</button></div></div>}
 </main></AppShell>
}
function CoachRow({coach,name,selected,bio,official,disabled,onOpen,children}:{coach:Coach;name:string;selected:boolean;bio:string|null;official:string|null;disabled:boolean;onOpen:()=>void;children:React.ReactNode}){
 const research='https://www.google.com/search?q='+encodeURIComponent((coach.colleges?.name||'')+' softball '+name+' email');
 return <><tr className="align-middle hover:bg-slate-50"><td className="px-4 py-3"><strong>{name}</strong><div className="mt-1 text-xs text-slate-600">{coach.title||'Coach'}</div></td><td className="px-4 py-3">{coach.colleges?.name||'—'}</td><td className="px-4 py-3 text-xs font-semibold">{divisions.find(([v])=>v===coach.colleges?.division)?.[1]||coach.colleges?.division||'—'}</td><td className="px-4 py-3"><div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold">{bio&&<a className="inline-flex items-center gap-1 text-blue-700 underline" href={bio} target="_blank" rel="noopener noreferrer">Coach bio <ExternalLink size={12}/></a>}{official&&official!==bio&&<a className="inline-flex items-center gap-1 text-blue-700 underline" href={official} target="_blank" rel="noopener noreferrer">Staff page <ExternalLink size={12}/></a>}<a className="inline-flex items-center gap-1 text-blue-700 underline" href={research} target="_blank" rel="noopener noreferrer">Search web <ExternalLink size={12}/></a></div></td><td className="px-4 py-3 text-right"><button type="button" className="btn whitespace-nowrap" disabled={disabled} onClick={onOpen}><Mail size={15}/>Add email</button></td></tr>{selected&&<tr><td colSpan={5} className="bg-slate-50 px-4 py-4">{children}</td></tr>}</>
}
