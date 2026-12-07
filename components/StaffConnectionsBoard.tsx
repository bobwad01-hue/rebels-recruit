'use client';
import { loadAdvisorTeamScope, matchesTeamFilter, UNASSIGNED_TEAM } from "@/lib/advisor-team-scope";

import RecruitingStagePill from '@/components/RecruitingStagePill';
import Link from 'next/link';import {useEffect,useMemo,useState} from 'react';import {ArrowRight,ChevronDown,ChevronUp,Search,School,Users,UserRound,ContactRound} from 'lucide-react';import {useSearchParams} from 'next/navigation';import {createClient} from '@/lib/supabase-browser';
import ConnectionsBoard,{connectionCardClass,coachInitials} from '@/components/ConnectionsBoard';
import {CollegeLogo} from '@/components/RebelsRecruitUI';
import {normalizeJourneyStage} from '@/lib/recruiting-journey';
import {resolveStaffOrganizationContext} from '@/lib/owner-preview';
import {resolveStaffAthleteScope} from '@/lib/staff-athlete-scope';
import WorkspaceTabs from '@/components/WorkspaceTabs';
type ConnectionView='schools'|'coaches'|'athletes';
const connectionTabs:{value:ConnectionView;label:string;icon:typeof School}[]=[{value:'schools',label:'By School',icon:School},{value:'coaches',label:'By Coach',icon:ContactRound},{value:'athletes',label:'By Athlete',icon:UserRound}];
const one=(v:any)=>Array.isArray(v)?v[0]:v;
const txt=(v:any)=>String(v||'').toLowerCase();const days=(d?:string|null)=>d?Math.max(0,Math.floor((Date.now()-new Date(`${d}T12:00:00`).getTime())/86400000)):null;const status=(s:any)=>String(s||'Researching').replace(/_/g,' ');
export default function StaffConnectionsBoard(){const c=createClient();const params=useSearchParams();const initialFocus=params.get('focus')||'';const [players,setPlayers]=useState<any[]>([]),[teams,setTeams]=useState<any[]>([]),[playerTeams,setPlayerTeams]=useState<Record<string,string[]>>({}),[colleges,setColleges]=useState<any[]>([]),[coaches,setCoaches]=useState<any[]>([]),[team,setTeam]=useState('all'),[player,setPlayer]=useState(params.get('player')||'all'),[stage,setStage]=useState(params.get('stage')||'all'),[search,setSearch]=useState(params.get('search')||''),[mode,setMode]=useState<'current'|'all'>('current'),[view,setView]=useState<ConnectionView>(initialFocus==='coaches'?'coaches':initialFocus==='schools'?'schools':params.get('player')&&params.get('player')!=='all'?'athletes':'schools'),[showSchools,setShowSchools]=useState(false),[showCoaches,setShowCoaches]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[emptyMessage,setEmptyMessage]=useState('');

async function load(){
  setLoading(true);
  setError('');
  setEmptyMessage('');
  try{
    const {data:{user},error:authError}=await c.auth.getUser();
    if(authError||!user)throw new Error('Your session has expired. Sign in again to view Connections.');

    // Preview is an explicitly authorized Super Owner context. Never fall back to live data
    // when a requested preview cannot be resolved.
    const context:any=await resolveStaffOrganizationContext(c,user.id,params);
    if(context?.error)throw new Error('Your organization access could not be loaded.');
    if(params.get('previewRole')&&!context?.preview)throw new Error('This preview is unavailable. Return to Support Mode and select a valid athlete or organization.');

    const activeView=typeof window!=='undefined'?window.localStorage.getItem('rr-active-view'):null;
    const resolved=await resolveStaffAthleteScope(c,user.id,context,activeView);
    const adminView=resolved.role==='admin'||resolved.role==='owner';
    const ids=resolved.ids;
    const advisorScope=adminView?null:await loadAdvisorTeamScope(c,user.id,ids,context?.organization_id,Boolean(context?.preview));
    const requestedPlayer=params.get('player');
    if(requestedPlayer&&requestedPlayer!=='all'&&!ids.includes(requestedPlayer)){
      throw new Error('This athlete is not available in your current Advisor or Admin view.');
    }
    if(!ids.length){
      setPlayers([]);setTeams(advisorScope?.teams||[]);setPlayerTeams({});setColleges([]);setCoaches([]);
      setEmptyMessage(adminView?'No active athletes are currently in this organization.':'No athletes are currently assigned to you. Active Advisor assignments will appear here.');
      return;
    }

    const [profilesResult,teamMembersResult,schoolsResult,coachesResult]=await Promise.all([
      c.from('profiles').select('id,full_name,email').in('id',ids),
      advisorScope?Promise.resolve({data:advisorScope.members,error:null}):c.from('team_members').select('team_id,user_id').in('user_id',ids),
      c.from('athlete_colleges').select('id,athlete_user_id,college_id,status,archived_at,colleges(id,name,division,state,city,conference,website,logo_url)').in('athlete_user_id',ids),
      c.from('athlete_coaches').select('id,athlete_user_id,coach_id,college_id,last_contact_date,archived_at,colleges(id,name,division,state,city,conference,website,logo_url),college_coaches(id,first_name,last_name,title,email,phone)').in('athlete_user_id',ids)
    ]);
    if(profilesResult.error)throw new Error('Athlete profiles could not be loaded.');
    if(teamMembersResult.error)throw new Error('Team assignments could not be loaded.');
    if(schoolsResult.error)throw new Error('School relationships could not be loaded.');
    if(coachesResult.error)throw new Error('Coach relationships could not be loaded.');
    const profileRows=profilesResult.data||[];
    if(!profileRows.length)throw new Error('The assigned athletes could not be accessed. Please check your access and try again.');

    const schoolRows=schoolsResult.data||[],coachRows=coachesResult.data||[];
    if(schoolRows.length&&!schoolRows.some((x:any)=>one(x.colleges))){
      throw new Error('School relationships were found, but school details could not be loaded.');
    }
    if(coachRows.length&&!coachRows.some((x:any)=>one(x.college_coaches))){
      throw new Error('Coach relationships were found, but coach details could not be loaded.');
    }

    const pt:Record<string,string[]>={};
    for(const tm of teamMembersResult.data||[]){
      if(!pt[tm.user_id])pt[tm.user_id]=[];
      pt[tm.user_id].push(tm.team_id);
    }
    const teamIds=[...new Set((teamMembersResult.data||[]).map((tm:any)=>String(tm.team_id)))];
    // Only show teams represented in the authorized roster.
    const teamResult=advisorScope?{data:advisorScope.teams,error:null}:teamIds.length
      ? await c.from('teams').select('id,name,age_group').in('id',teamIds).is('archived_at',null).order('name')
      : {data:[],error:null};
    if(teamResult.error)throw new Error('Team filters could not be loaded.');

    const names=new Map(profileRows.map((x:any)=>[x.id,x.full_name||x.email||'Player']));
    setPlayers([...profileRows].sort((a:any,b:any)=>String(a.full_name||a.email||'').localeCompare(String(b.full_name||b.email||''))));
    setTeams(teamResult.data||[]);
    setPlayerTeams(pt);
    setColleges(schoolRows.map((x:any)=>({...x,playerName:names.get(x.athlete_user_id)||'Player'})));
    setCoaches(coachRows.map((x:any)=>({...x,playerName:names.get(x.athlete_user_id)||'Player'})));
  }catch(e){
    setError(e instanceof Error?e.message:'Connections could not be loaded. Please try again.');
  }finally{
    setLoading(false);
  }
}
useEffect(()=>{void load()},[]);
const q=txt(search.trim());const stageKey=txt(stage).replace(/[\s_-]/g,'');const teamPlayerIds=new Set(team==='all'?players.map((p:any)=>p.id):players.filter((p:any)=>matchesTeamFilter(team,playerTeams[p.id]||[])).map((p:any)=>p.id));const availablePlayers=team==='all'?players:players.filter((p:any)=>teamPlayerIds.has(p.id));const scope=(r:any)=>(team==='all'||teamPlayerIds.has(r.athlete_user_id))&&(player==='all'||r.athlete_user_id===player)&&(mode==='all'||!r.archived_at);const stageMatch=(r:any)=>stage==='all'||txt(status(r.status)).replace(/[\s_-]/g,'')===stageKey;const schoolGroups=useMemo(()=>{const m=new Map<string,any>();for(const r of colleges.filter(r=>scope(r)&&stageMatch(r))){const s=one(r.colleges);if(!s)continue;if(q&&![r.playerName,s.name,s.division,s.state,s.city,s.conference,r.status].filter(Boolean).join(' ').toLowerCase().includes(q))continue;const g=m.get(s.id)||{school:s,rows:[],last:''};g.rows.push(r);for(const cr of coaches.filter(x=>x.athlete_user_id===r.athlete_user_id&&one(x.colleges)?.id===s.id&&!x.archived_at))if(cr.last_contact_date&&cr.last_contact_date>g.last)g.last=cr.last_contact_date;m.set(s.id,g)}return [...m.values()].sort((a,b)=>String(a.school.name).localeCompare(String(b.school.name)))},[colleges,coaches,team,player,stage,mode,q,playerTeams,players]);const coachGroups=useMemo(()=>{const m=new Map<string,any>();for(const r of coaches.filter(r=>scope(r)&&(stage==='all'||colleges.some((ac:any)=>ac.athlete_user_id===r.athlete_user_id&&one(ac.colleges)?.id===one(r.colleges)?.id&&stageMatch(ac))))){const ch=one(r.college_coaches),s=one(r.colleges);if(!ch)continue;if(q&&![r.playerName,ch.first_name,ch.last_name,ch.title,ch.email,s?.name,s?.division,s?.state].filter(Boolean).join(' ').toLowerCase().includes(q))continue;const g=m.get(ch.id)||{coach:ch,school:s,rows:[],last:''};g.rows.push(r);if(r.last_contact_date&&r.last_contact_date>g.last)g.last=r.last_contact_date;m.set(ch.id,g)}return [...m.values()].sort((a,b)=>String(a.coach.last_name||'').localeCompare(String(b.coach.last_name||'')))},[coaches,colleges,team,player,stage,mode,q,playerTeams,players]);const selectedPlayer=player!=='all'&&teamPlayerIds.has(player);const schoolView=schoolGroups.length>5&&!showSchools?schoolGroups.slice(0,5):schoolGroups,coachView=coachGroups.length>5&&!showCoaches?coachGroups.slice(0,5):coachGroups;
useEffect(()=>{if(initialFocus==='coaches'||initialFocus==='schools')setView(initialFocus)},[initialFocus]);
const contextHref=(href:string,athlete?:string)=>{const u=new URL(href,'https://rltnl.com');if(athlete)u.searchParams.set('athlete',athlete);for(const k of ['previewRole','previewAthlete','previewOrganization']){const v=params.get(k);if(v)u.searchParams.set(k,v)}return u.pathname+u.search+u.hash};
if(loading)return <div className="card p-10 text-center muted">Loading Connections...</div>;
if(error)return <div role="alert" className="card p-6"><h2 className="font-black text-lg">Connections unavailable</h2><p className="muted text-sm mt-2">{error}</p><button type="button" className="btn mt-4" onClick={()=>void load()}>Try Again</button></div>;
if(emptyMessage)return <div className="rr-empty-state"><div className="font-black">No athlete relationships to display</div><p className="muted text-sm mt-2">{emptyMessage}</p><button type="button" className="btn mt-4" onClick={()=>void load()}>Refresh Connections</button></div>;
return <WorkspaceTabs tabs={connectionTabs} value={view} onChange={setView} label="Connection views"><div className="card p-4 mb-5"><div className="flex flex-col lg:flex-row gap-3">{view!=='athletes'&&<><div className="inline-flex rounded-xl border bg-white p-1 self-start"><button onClick={()=>setMode('current')} className={`px-4 py-2 rounded-lg text-sm font-black ${mode==='current'?'bg-slate-900 text-white':''}`}>Current Relationships</button><button onClick={()=>setMode('all')} className={`px-4 py-2 rounded-lg text-sm font-black ${mode==='all'?'bg-slate-900 text-white':''}`}>Include Past</button></div><label className="rr-search-shell flex-1 flex items-center gap-2 border rounded-xl px-3 bg-white"><Search size={17}/><span className="sr-only">Search Connections</span><input value={search} onChange={e=>setSearch(e.target.value)} className="rr-search-input w-full py-2.5 outline-none" placeholder="Search players, schools or coaches"/></label></>}<select aria-label="Filter by team" className="input lg:w-52" value={team} onChange={e=>{setTeam(e.target.value);setPlayer('all')}}><option value="all">All Teams</option>{players.some(p=>!(playerTeams[p.id]||[]).length)&&<option value={UNASSIGNED_TEAM}>Unassigned</option>}{teams.map((t:any)=><option key={t.id} value={t.id}>{t.name}{t.age_group?` · ${t.age_group}`:''}</option>)}</select><select aria-label="Filter by player" className="input lg:w-64" value={player} onChange={e=>setPlayer(e.target.value)}><option value="all">{view==='athletes'?'Select an athlete':'All Players'}</option>{availablePlayers.map(p=><option key={p.id} value={p.id}>{p.full_name||p.email}</option>)}</select>{stage!=='all'&&<div className="inline-flex items-center gap-2 rounded-lg border bg-slate-50 px-3 py-2 text-sm font-semibold"><span>Journey: {stage}</span><button type="button" className="font-black text-slate-500 hover:text-slate-900" onClick={()=>setStage('all')}>×</button></div>}</div></div>
{view==='athletes'&&(selectedPlayer?<ConnectionsBoard key={[player,team,mode,stage].join("|")} athleteId={player} initialColleges={colleges.filter(r=>r.athlete_user_id===player)} initialCoaches={coaches.filter(r=>r.athlete_user_id===player)} initialSearch={search} initialMode={mode} initialFilter={stage==="all"?"all":normalizeJourneyStage(stage)} recruitingStage="recruit" readOnly embedded showOutsideCoaches={false} hrefContext={href=>contextHref(href,player)}/>:<div className="rr-empty-state"><Users size={22} className="mx-auto mb-2 text-slate-400"/><div className="font-black">Select an athlete</div><p className="muted text-sm mt-1">View their school and coach relationships.</p></div>)}
{view==='schools'&&<div id="school-relationships" className="scroll-mt-24"><Section eyebrow="SCHOOL RELATIONSHIPS" title="Schools" count={schoolGroups.length} expanded={showSchools} onToggle={()=>setShowSchools(v=>!v)} icon={<School size={20}/>}>{<div className="grid gap-3">{schoolView.map(g=>{const href=contextHref(`/colleges/${g.school.id}?staff=1`);return <article key={g.school.id} className={`${connectionCardClass} !py-3`}><Link href={href} className="block group"><div className="flex items-center gap-3"><CollegeLogo name={g.school.name||"School"} logoUrl={g.school.logo_url} website={g.school.website} size="lg"/><div className="min-w-0"><div className="font-black text-lg group-hover:text-red-700">{g.school.name}</div><div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-600">{[g.school.division||"Division not listed",[g.school.city,g.school.state].filter(Boolean).join(", ")||"Location not listed",g.school.conference].filter(Boolean).join(" · ")}</div></div></div>{g.last&&<div className="text-xs font-semibold mt-3">Last recorded coach contact: {days(g.last)} day{days(g.last)===1?'':'s'} ago</div>}<div className="text-xs font-black mt-2 inline-flex items-center gap-1">Review School <ArrowRight size={13}/></div></Link><div className="mt-2 space-y-1.5">{g.rows.map((r:any)=><div key={r.id} className="border rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2"><Link href={contextHref(`/players/${r.athlete_user_id}`)} className="font-semibold text-sm hover:text-red-700">{r.playerName}</Link><Link href={contextHref(`/colleges/${g.school.id}`,r.athlete_user_id)} className="flex items-center gap-2"><RecruitingStagePill stage={r.status} archived={!!r.archived_at} archivedLabel="Past"/><ArrowRight size={13}/></Link></div>)}</div></article>})}</div>}</Section></div>}
{view==='coaches'&&<div id="coach-relationships" className="scroll-mt-24"><Section eyebrow="COACH RELATIONSHIPS" title="Coaches" count={coachGroups.length} expanded={showCoaches} onToggle={()=>setShowCoaches(v=>!v)} icon={<Users size={20}/>}>{<div className="grid gap-3">{coachView.map(g=>{const coachName=[g.coach.first_name,g.coach.last_name].filter(Boolean).join(' ')||'Coach';const rawTitle=String(g.coach.title||'').trim(),t=rawTitle.toLowerCase(),coachRole=t.includes('head')&&!t.includes('associate')?'Head Coach':t.includes('associate')?'Assoc. Head Coach':t.includes('assistant')||t.includes('asst')?'Asst. Coach':rawTitle||'Coach';const href=contextHref(`/coaches/${g.coach.id}?staff=1`);return <article key={g.coach.id} className={`${connectionCardClass} !py-3`}><Link href={href} className="block group"><div className="flex items-center gap-2.5"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-black text-slate-700">{coachInitials(g.coach.first_name,g.coach.last_name)}</span><div className="font-black text-lg group-hover:text-red-700">{coachName}</div></div><div className="muted text-sm mt-1">{coachRole} · {g.school?.name||'School not listed'}</div><div className="text-xs mt-1">{g.coach.email||'Email not listed'}</div>{g.last&&<div className="text-xs font-semibold mt-2">Last recorded contact: {days(g.last)} day{days(g.last)===1?'':'s'} ago</div>}<div className="text-xs font-black mt-2 inline-flex items-center gap-1">Review Coach <ArrowRight size={13}/></div></Link><div className="mt-2 space-y-1.5">{g.rows.map((r:any)=><div key={r.id} className="border rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2"><Link href={contextHref(`/players/${r.athlete_user_id}`)} className="font-semibold text-sm hover:text-red-700">{r.playerName}</Link><Link href={contextHref(`/coaches/${g.coach.id}`,r.athlete_user_id)} className="flex items-center gap-2"><span className="text-xs font-bold">Review Relationship</span>{r.archived_at&&<span className="status-pill">Past</span>}<ArrowRight size={13}/></Link></div>)}</div></article>})}</div>}</Section></div>}</WorkspaceTabs>}
function Section({eyebrow,title,count,expanded,onToggle,icon,children}:{eyebrow:string;title:string;count:number;expanded:boolean;onToggle:()=>void;icon:any;children:any}){const has=count>5;return <section className="mt-4"><div className="flex items-start justify-between gap-3 mb-4"><div><div className="rr-eyebrow">{eyebrow}</div><div className="flex items-center gap-2">{icon}<h2 className="font-black text-xl">{title} ({count})</h2></div></div></div>{children}{!count&&<div className="rr-empty-state"><div className="font-black">No {title.toLowerCase()} match this view.</div></div>}{has&&<button onClick={onToggle} className="w-full mt-4 rounded-xl border bg-white py-3 text-sm font-black flex items-center justify-center gap-2">{expanded?<><ChevronUp size={16}/>View Less</>:<><ChevronDown size={16}/>View All {count} {title}</>}</button>}</section>}
