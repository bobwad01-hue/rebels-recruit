'use client';
import { loadAdvisorTeamScope, matchesTeamFilter, UNASSIGNED_TEAM } from "@/lib/advisor-team-scope";

import {useEffect,useState} from 'react';
import Link from 'next/link';
import {CalendarDays,Search,History,ChevronDown,ChevronUp,ExternalLink,Edit3,Trash2} from 'lucide-react';
import RecruitingCalendar from '@/components/RecruitingCalendar';
import CalendarAttendanceModal from '@/components/CalendarAttendanceModal';
import {calendarEventCategory,availableCalendarEvents,type ScheduleItem} from '@/lib/recruiting-calendar';
import WorkspaceTabs from '@/components/WorkspaceTabs';
import EventFilters,{EMPTY_EVENT_FILTERS} from '@/components/EventFilters';
import {EventIdentity,EVENT_CARD_CLASS,EventFollowupIndicator} from '@/components/EventCardUI';
import EventHistoricalSummary,{DEBRIEF_FIELDS,EVENT_REMINDER_FIELDS} from '@/components/EventHistoricalSummary';
import {createClient} from '@/lib/supabase-browser';
import {resolveStaffOrganizationContext} from '@/lib/owner-preview';
import {resolveStaffAthleteScope} from '@/lib/staff-athlete-scope';
import {eventCategoryLabels,eventDivision,eventPrepCount,eventNeedsFollowup,eventIsPast,matchesEventFilters,personalPastEvent,type EventTab} from '@/lib/event-workspace';
import {eventInfoUrl} from '@/lib/event-links';

type Participant={athleteId:string;event:any;status:string;prep:any;debrief:any;reminders:any[];historyOnly?:boolean};
const one=(v:any)=>Array.isArray(v)?v[0]:v;
const recruiting=(e:any)=>/camp|visit|showcase|prospect|recruit/i.test(String(e.name||'')+' '+String(e.type||''));
const eventKey=(p:Participant)=>String(p.event.calendarEventId||p.event.id);
const participantKey=(p:Participant)=>p.athleteId+':'+p.event.id;
const prepNeeded=(p:Participant)=>!p.historyOnly&&recruiting(p.event)&&eventPrepCount(p.prep)<5;
const followNeeded=(p:Participant)=>!p.historyOnly&&eventNeedsFollowup(p.event,p.status,p.debrief,p.reminders);
const tabOptions=[{value:'calendar' as const,label:'Calendar',icon:CalendarDays},{value:'mine' as const,label:"My Athletes’ Events",icon:CalendarDays},{value:'find' as const,label:'Find Events',icon:Search},{value:'past' as const,label:'Past Events',icon:History}];
async function allRows(make:()=>any){const rows:any[]=[];for(let offset=0;;offset+=500){const r=await make().range(offset,offset+499);if(r.error)throw r.error;rows.push(...(r.data||[]));if((r.data||[]).length<500)return rows}}
function PrepDetails({entry}:{entry:Participant}){const p=entry.prep,checks=[['School relationship reviewed',p?.conversation_reviewed],['Video/profile ready',p?.video_ready],['Target coaches selected',!!p?.target_coach_ids?.length],['Three questions prepared',(p?.questions||[]).filter((q:string)=>q?.trim()).length>=3],['Personal goal set',!!p?.personal_goal?.trim()]];return <div className="rounded-xl border p-4 bg-slate-50 space-y-3"><div className="flex justify-between gap-2"><h4 className="font-bold">Event preparation</h4><span className="text-xs font-semibold">{eventPrepCount(p)} of 5 complete</span></div><div className="grid sm:grid-cols-2 gap-2">{checks.map(([label,done])=><div key={String(label)} className="text-sm flex gap-2 items-center"><span className={done?'text-green-700':'text-slate-500'}>{done?'✓':'○'}</span>{label}</div>)}</div>{p?.personal_goal&&<div className="text-sm"><b>Personal goal</b><p className="whitespace-pre-wrap break-words">{p.personal_goal}</p></div>}{p?.questions?.some((q:string)=>q?.trim())&&<div className="text-sm"><b>Questions for coaches</b><ul className="list-disc pl-5">{p.questions.filter((q:string)=>q?.trim()).map((q:string,i:number)=><li key={i}>{q}</li>)}</ul></div>}<div className="text-xs text-slate-600">Pre-event outreach: {entry.reminders.some(r=>r.reminder_kind==='event_prearrival_email'&&r.status==='completed')?'Recorded complete':'Not recorded complete'}</div></div>}
export default function AdvisorEvents({events,today,actor,organizationId,previewReadOnly,onAdd,onEdit,onDelete,calendarUrl,sourceWarning}:{events:any[];today:string;actor:string;organizationId:string;previewReadOnly:boolean;onAdd:()=>void;onEdit:(e:any)=>void;onDelete:(e:any)=>void;calendarUrl:(e:any)=>string;sourceWarning:string}){
 const [tab,setTab]=useState<EventTab>('calendar'),[filters,setFilters]=useState(EMPTY_EVENT_FILTERS),[team,setTeam]=useState('all'),[athlete,setAthlete]=useState('all'),[roster,setRoster]=useState<any[]>([]),[teams,setTeams]=useState<any[]>([]),[members,setMembers]=useState<any[]>([]),[entries,setEntries]=useState<Participant[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[warning,setWarning]=useState(''),[expanded,setExpanded]=useState(''),[calendarParticipantKey,setCalendarParticipantKey]=useState(''),[calendarOpportunityId,setCalendarOpportunityId]=useState(''),[limit,setLimit]=useState(5),[retry,setRetry]=useState(0);
 useEffect(()=>{let live=true;void(async()=>{setLoading(true);setError('');setWarning('');setEntries([]);setRoster([]);setTeams([]);setMembers([]);try{
 const c=createClient(),{data:{user},error:authError}=await c.auth.getUser();if(authError||!user)throw Error('Sign in again.');
 const params=new URLSearchParams(window.location.search),ctx=await resolveStaffOrganizationContext(c,user.id,params);if(params.has('previewRole')&&!ctx?.preview)throw Error('Preview access unavailable.');
 const scope=await resolveStaffAthleteScope(c,user.id,ctx,'advisor');if(scope.role!=='advisor')throw Error('Advisor access unavailable.');
 const ids=scope.ids;const advisorScope=await loadAdvisorTeamScope(c,user.id,ids,ctx?.organization_id,Boolean(ctx?.preview));if(!ids.length){if(live){setRoster([]);setTeams(advisorScope.teams)}return}
 const [profiles,tm,attendance,debriefs,preps,reminders]=await Promise.all([
 allRows(()=>c.from('profiles').select('id,full_name').in('id',ids).order('id')),
 Promise.resolve(advisorScope.members),
 allRows(()=>c.from('athlete_events').select('id,athlete_user_id,event_id,status,events(id,name,date,type,location,college_id,registration_url,colleges(id,name,division,logo_url,website))').in('athlete_user_id',ids).order('id')),
 allRows(()=>c.from('event_debriefs').select('athlete_user_id,'+DEBRIEF_FIELDS).in('athlete_user_id',ids).order('id')),
 allRows(()=>c.from('event_preparations').select('athlete_user_id,event_id,conversation_reviewed,video_ready,target_coach_ids,questions,personal_goal').in('athlete_user_id',ids).order('athlete_user_id').order('event_id')),
 allRows(()=>c.from('reminders').select('athlete_user_id,'+EVENT_REMINDER_FIELDS).in('athlete_user_id',ids).not('event_id','is',null).order('id'))
 ]);
 const teamRows=advisorScope.teams;
 const known=new Set(attendance.map(r=>r.athlete_user_id+':'+r.event_id)),extraIds=[...new Set(debriefs.filter(d=>!known.has(d.athlete_user_id+':'+d.event_id)).map(d=>String(d.event_id)))];
 const extra=extraIds.length?await allRows(()=>c.from('events').select('id,name,date,type,location,college_id,registration_url,colleges(id,name,division,logo_url,website)').in('id',extraIds).order('id')):[];
 const extraMap=new Map(extra.map(e=>[e.id,e]));
 const data=[...attendance,...debriefs.filter(d=>!known.has(d.athlete_user_id+':'+d.event_id)&&extraMap.has(d.event_id)).map(d=>({athlete_user_id:d.athlete_user_id,event_id:d.event_id,status:'',events:extraMap.get(d.event_id)}))];
 let history:any={links:{},legacy:[]};try{const qs=new URLSearchParams();for(const k of ['previewRole','previewAthlete','previewOrg']){const v=params.get(k);if(v)qs.set(k,v)}const res=await fetch('/api/advisors/event-history?'+qs,{cache:'no-store'});if(!res.ok)throw Error();history=await res.json()}catch{if(live)setWarning('Some subscribed calendar history is unavailable. Local event records are still shown.')}
 const mapped:Participant[]=data.filter(r=>ids.includes(r.athlete_user_id)&&one(r.events)).map(r=>{const key=r.athlete_user_id+':'+r.event_id;return {athleteId:r.athlete_user_id,event:{...one(r.events),calendarEventId:history.links?.[key]},status:r.status||'',prep:preps.find(x=>x.athlete_user_id===r.athlete_user_id&&x.event_id===r.event_id),debrief:debriefs.find(x=>x.athlete_user_id===r.athlete_user_id&&x.event_id===r.event_id),reminders:reminders.filter(x=>x.athlete_user_id===r.athlete_user_id&&x.event_id===r.event_id)}});
 const linked=new Set(mapped.map(p=>p.athleteId+':'+eventKey(p)));for(const r of history.legacy||[]){if(ids.includes(r.athleteId)&&!linked.has(r.athleteId+':'+r.event.id))mapped.push({athleteId:r.athleteId,event:r.event,status:'going',prep:null,debrief:null,reminders:[],historyOnly:true})}
 if(live){setRoster(ids.map(id=>profiles.find(p=>p.id===id)||{id,full_name:'Athlete'}).sort((a,b)=>String(a.full_name).localeCompare(String(b.full_name))));setTeams(teamRows.sort((a,b)=>String(a.name).localeCompare(String(b.name))));setMembers(tm);setEntries(mapped);if(attendance.some(r=>!one(r.events))||extraIds.some(id=>!extraMap.has(id))||Object.keys(history.links||{}).some(key=>!mapped.some(p=>participantKey(p)===key)))setWarning('Some linked event details are unavailable under your current access.')}
 }catch{if(live)setError('Athlete events could not be loaded. Try again before treating this as an empty roster.')}finally{if(live)setLoading(false)}})();return()=>{live=false}},[retry]);
 useEffect(()=>{const handler=()=>setRetry(v=>v+1);window.addEventListener('rr:data-changed',handler);return()=>window.removeEventListener('rr:data-changed',handler)},[]);
 const scopedRoster=roster.filter(p=>matchesTeamFilter(team,members.filter(m=>m.user_id===p.id).map(m=>m.team_id)));
 const allowedIds=new Set(scopedRoster.filter(p=>athlete==='all'||p.id===athlete).map(p=>p.id));
 const scoped=entries.filter(p=>allowedIds.has(p.athleteId));
 const calendarParticipant=scoped.find(p=>participantKey(p)===calendarParticipantKey);
 const upcoming=scoped.filter(p=>!eventIsPast(p.event,today)&&p.status==='going'),past=scoped.filter(p=>eventIsPast(p.event,today)&&personalPastEvent(p.status,p.debrief)),unfinished=past.filter(followNeeded);
 const grouped=(items:Participant[])=>{const m=new Map<string,{event:any;people:Participant[]}>();for(const p of items){const key=eventKey(p);if(!m.has(key))m.set(key,{event:p.event,people:[]});m.get(key)!.people.push(p)}return [...m.entries()].map(([key,value])=>({key,...value}))};
 const groups=grouped(tab==='past'?past:upcoming).filter(g=>matchesEventFilters(g.event,filters,today)).sort((a,b)=>tab==='past'?String(b.event.date).localeCompare(String(a.event.date)):String(a.event.date).localeCompare(String(b.event.date)));
 const allowedLocal=new Set(entries.map(p=>p.event.id));
 const mirrored=new Set(entries.filter(p=>p.event.calendarEventId).map(p=>p.event.id));
 const directory=events.filter(e=>!eventIsPast(e,today)&&matchesEventFilters(e,filters,today)&&!mirrored.has(e.id)&&(e._source==='org'||e.created_by_user_id===actor||(!!organizationId&&e.organization_id===organizationId)||allowedLocal.has(e.id))).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 const visibleDirectory=directory.slice(0,limit);
 // Use the same discovery scope without applying the Find Events search filters.
 // Private athlete-created events never become available opportunities for other athletes.
 const scopedTeams=new Set(members.filter(m=>allowedIds.has(m.user_id)).map(m=>String(m.team_id)));
 const scopedOrgs=new Set(teams.filter(t=>scopedTeams.has(String(t.id))).map(t=>String(t.organization_id)));
 if(organizationId&&allowedIds.size)scopedOrgs.add(organizationId);
 const opportunities=events.filter(e=>{
  if(mirrored.has(e.id))return false;
  if(e._source==='org'){
   if(!scopedOrgs.has(String(e.organizationId||e.organization_id||'')))return false;
   return e.allTeams===true||(e.teamIds||[]).some((id:string)=>scopedTeams.has(String(id)));
  }
  return Boolean(organizationId&&e.organization_id===organizationId&&allowedIds.size);
 });
 const committed=scoped.filter(p=>p.status==='going');
 const committedIds=new Set<string>(committed.flatMap(p=>[String(p.event.id),eventKey(p)]));
 const availableEvents=availableCalendarEvents(opportunities,committedIds,today);
 const calendarOpportunity=availableEvents.find(e=>e.id===calendarOpportunityId);
 const calendarItems:ScheduleItem[]=[...committed.map(p=>({id:'event:'+participantKey(p),title:p.event.name+' · '+(roster.find(a=>a.id===p.athleteId)?.full_name||'Athlete'),date:p.event.date,endDate:p.event.end_date||events.find(e=>e.id===eventKey(p))?.end_date||undefined,category:calendarEventCategory(p.event),detail:p.event.location})),...availableEvents.map(e=>({id:'available:'+e.id,title:e.name,date:e.date,endDate:e.end_date||undefined,category:'available' as const,detail:e.location}))];
 function changeTab(next:EventTab){setTab(next);setFilters(EMPTY_EVENT_FILTERS);setExpanded('');setLimit(5)}
 function recommend(e:any){const q=new URLSearchParams({title:'Review recruiting event: '+e.name,description:[e.date,e.location,eventInfoUrl(e)].filter(Boolean).join(' · ')});return '/advisors/tasks?'+q}
 const rosterIds=new Set(roster.map(p=>p.id));
 const name=(id:string)=>roster.find(p=>p.id===id)?.full_name||'Athlete';
 function eventHeader(e:any){const url=eventInfoUrl(e);return <div className="flex flex-wrap justify-between gap-3"><EventIdentity date={e.date} school={e._college||one(e.colleges)}><h3 className="font-black">{e.name}</h3>{e.location&&<p className="text-xs text-slate-600 mt-1">{e.location}</p>}<div className="flex flex-wrap gap-1.5 mt-2">{eventCategoryLabels(e).map(label=><span key={label} className="pill">{label}</span>)}{eventDivision(e)&&<span className="pill">{eventDivision(e)}</span>}</div></EventIdentity><div className="flex flex-wrap gap-2 items-start">{url&&<a href={url} target="_blank" rel="noreferrer" className="btn text-xs"><ExternalLink size={14}/>View Details</a>}{!eventIsPast(e,today)&&<a href={calendarUrl(e)} target="_blank" rel="noreferrer" className="btn text-xs">Add to Google Calendar</a>}</div></div>}
 function groupCard(g:{key:string;event:any;people:Participant[]}){const isPast=eventIsPast(g.event,today);return <article key={g.key} className={isPast?"py-4 first:pt-0 last:pb-0":EVENT_CARD_CLASS}>{eventHeader(g.event)}<div className={isPast?"mt-3":"mt-3 border-t pt-3"}><p className="text-xs font-bold text-slate-600 mb-2">{g.people.length} athlete{g.people.length===1?'':'s'} {isPast?'':'going'}</p>{g.people.map(p=>{const key=participantKey(p),open=expanded===key;return <div key={key} className={isPast?"mb-2 last:mb-0":"border rounded-lg mb-2 last:mb-0"}><button type="button" aria-expanded={open} onClick={()=>setExpanded(open?'':key)} className={"w-full flex flex-wrap items-center text-left gap-2 px-3 py-2.5 "+(isPast?"rounded-lg bg-slate-50 hover:bg-slate-100":"")}><b className={isPast?"text-sm mr-2":"text-sm flex-1"}>{name(p.athleteId)}</b>{p.historyOnly?<span className="text-xs text-slate-600">RSVP only</span>:isPast?<EventFollowupIndicator status={p.status} debrief={p.debrief} reminders={p.reminders}/>:recruiting(p.event)?<span className={'text-xs font-bold '+(prepNeeded(p)?'text-amber-800':'text-green-700')}>{prepNeeded(p)?'Needs preparation':'Preparation complete'}</span>:<span className="text-xs text-green-700">Going</span>}{open?<ChevronUp size={16} className={isPast?"ml-auto shrink-0":undefined}/>:<ChevronDown size={16} className={isPast?"ml-auto shrink-0":undefined}/>}</button>{open&&<div className={isPast?"px-3 pt-3 pb-2 space-y-3":"p-3 border-t space-y-2"}>{isPast&&<p className="text-xs text-slate-600">{p.status==='going'?'RSVP: Going':p.status==='not_going'?'RSVP: Not Going':'Debrief recorded'} · RSVP does not confirm attendance.</p>}{p.historyOnly?<p className="text-sm text-slate-600">No linked preparation or debrief record is available.</p>:isPast?<EventHistoricalSummary event={p.event} athleteId={p.athleteId} debrief={p.debrief} reminders={p.reminders} role="staff" embedded/>:<PrepDetails entry={p}/>}</div>}</div>})}</div></article>}
 return <WorkspaceTabs tabs={tabOptions} value={tab} onChange={changeTab} label="Advisor Events views">
 {loading?<div className="card p-8 text-center muted">Loading athlete events…</div>:error?<div role="alert" className="card p-5"><p>{error}</p><button className="btn mt-3" onClick={()=>setRetry(v=>v+1)}>Try Again</button></div>:<>
 {warning&&<p role="status" className="mb-4 text-sm text-amber-800">{warning}</p>}{sourceWarning&&tab==='find'&&<p role="status" className="mb-4 text-sm text-amber-800">{sourceWarning}</p>}
 {tab!=='find'&&<div className="flex flex-wrap gap-3 mb-5"><label className="flex items-center gap-2 text-sm font-medium">Team<select className="input !w-auto min-w-[135px]" value={team} onChange={e=>{setTeam(e.target.value);setAthlete('all');setExpanded('');setLimit(5)}}><option value="all">All Teams</option>{roster.some(p=>!members.some(m=>m.user_id===p.id))&&<option value={UNASSIGNED_TEAM}>Unassigned</option>}{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label><label className="flex items-center gap-2 text-sm font-medium">Athlete<select className="input !w-auto min-w-[160px]" value={athlete} onChange={e=>{setAthlete(e.target.value);setExpanded('');setLimit(5)}}><option value="all">All athletes</option>{scopedRoster.map(p=><option key={p.id} value={p.id}>{p.full_name||'Athlete'}</option>)}</select></label></div>}
 {tab==='calendar'&&<RecruitingCalendar today={today} role="advisor" athleteIds={[...allowedIds]} readOnly={previewReadOnly} events={calendarItems} directEventDetails onOpen={item=>{if(item.category==='available'){setCalendarOpportunityId(item.id.slice('available:'.length));return}const p=scoped.find(p=>'event:'+participantKey(p)===item.id);if(p)setCalendarParticipantKey(participantKey(p))}}/>}
 {tab!=='calendar'&&<><section className="card p-4 sm:p-5"><div className="flex justify-between items-center gap-3 mb-4"><h2 className="font-black text-lg">{tab==='mine'?'Upcoming Events':tab==='past'?'Past Events':'Recruiting Opportunities'} <span className="pill">{tab==='find'?directory.length:groups.length}</span></h2>{tab!=='past'&&!previewReadOnly&&<button className="btn btn-red" onClick={()=>{changeTab('find');onAdd()}}>+ Add Event</button>}</div>
 {tab==='mine'&&<div className="mb-4" data-event-filters="upcoming"><EventFilters values={filters} onChange={(key,value)=>{setFilters(v=>({...v,[key]:value}));setLimit(5)}} onClear={()=>{setFilters(EMPTY_EVENT_FILTERS);setLimit(5)}} past={false}/></div>}
 {tab==='find'&&<div className="mb-4" data-event-filters="find"><EventFilters values={filters} onChange={(key,value)=>{setFilters(v=>({...v,[key]:value}));setLimit(5)}} onClear={()=>{setFilters(EMPTY_EVENT_FILTERS);setLimit(5)}} past={false}/></div>}
 {tab==='past'&&<div className="mb-4" data-event-filters="past"><EventFilters values={filters} onChange={(key,value)=>{setFilters(v=>({...v,[key]:value}));setLimit(5)}} onClear={()=>{setFilters(EMPTY_EVENT_FILTERS);setLimit(5)}} past={true}/></div>}
 <div className={tab!=='mine'?"divide-y divide-slate-200":"space-y-3"}>{tab==='find'?visibleDirectory.map(e=>{
 const local=entries.filter(p=>p.status==='going'&&(p.event.id===e.id||p.event.calendarEventId===e.id));
 const people=[...new Set(local.map(p=>p.athleteId))].filter(id=>rosterIds.has(id)),url=eventInfoUrl(e);
 return <article className="py-4 first:pt-0 last:pb-0" key={e.id} data-event-directory-row>
  <EventIdentity date={e.date} school={e._college||one(e.colleges)}>
   <h3 className="font-black break-words">{e.name}</h3>{e.location&&<p className="text-xs text-slate-600 mt-1">{e.location}</p>}
   <div className="flex flex-wrap gap-1.5 mt-2">{eventCategoryLabels(e).map(label=><span key={label} className="pill">{label}</span>)}{eventDivision(e)&&<span className="pill">{eventDivision(e)}</span>}</div>
   <p className="text-xs text-slate-600 mt-3">{people.length? <><b>{people.length} athlete{people.length===1?'':'s'} going:</b> {people.map(name).join(', ')}</> : e._source==='org'&&warning?'Calendar attendance may be incomplete':'0 athletes going'}</p>
   <div className="flex flex-wrap items-center gap-2 mt-3">
    {url&&<a href={url} target="_blank" rel="noreferrer" className="btn text-xs"><ExternalLink size={14}/>View Details</a>}
    <a href={calendarUrl(e)} target="_blank" rel="noreferrer" className="btn text-xs">Add to Google Calendar</a>
    {!previewReadOnly&&<Link className="btn text-xs" href={recommend(e)}>Recommend Event →</Link>}
    {e._source==='local'&&e.created_by_user_id===actor&&!previewReadOnly&&<><button className="btn text-xs" onClick={()=>onEdit(e)}><Edit3 size={14}/>Edit</button><button className="btn text-xs" onClick={()=>onDelete(e)}><Trash2 size={14}/>Delete</button></>}
   </div>
  </EventIdentity>
 </article>}):groups.slice(0,limit).map(groupCard)}
 {(tab==='find'?directory.length:groups.length)>limit&&<button className="btn w-full" onClick={()=>setLimit(v=>v+5)}>Load More</button>}
 {!(tab==='find'?directory.length:groups.length)&&<div className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-600">{tab==='mine'?'No upcoming events marked Going.':tab==='past'?'No past events match this selection.':'No events match these filters.'}{tab==='mine'&&<button className="btn ml-2" onClick={()=>changeTab('find')}>Find Events</button>}</div>}</div></section>
 {tab==='mine'&&unfinished.length>0&&<section className="card p-4 mt-5"><h2 className="font-black text-lg mb-3">Needs Follow-Up <span className="pill">{unfinished.length}</span></h2>{unfinished.map(p=><div key={participantKey(p)} className="flex flex-wrap items-center gap-3 border-t py-3"><div className="flex-1 min-w-0"><h3 className="text-sm font-bold break-words">{p.event.name}</h3><p className="text-xs text-slate-600 mt-1">{name(p.athleteId)}</p><div className="mt-1"><EventFollowupIndicator status={p.status} debrief={p.debrief} reminders={p.reminders}/></div></div><button className="btn text-xs" onClick={()=>{setTab('past');setFilters(EMPTY_EVENT_FILTERS);setLimit(Math.max(past.length,5));setExpanded(participantKey(p))}}>Review Event →</button></div>)}</section>}
 </>}
 </>}
 {calendarOpportunity&&<CalendarAttendanceModal event={calendarOpportunity} school={calendarOpportunity._college||one(calendarOpportunity.colleges)} showAttendance={false} onClose={()=>setCalendarOpportunityId('')} actions={<div className="space-y-3"><p className="text-sm font-semibold text-slate-600">Available opportunity · no Going RSVP in this athlete selection.</p>{!previewReadOnly&&<Link className="btn" href={recommend(calendarOpportunity)}>Recommend Event →</Link>}</div>}/>}
 {calendarParticipant&&<CalendarAttendanceModal event={calendarParticipant.event} school={calendarParticipant.event._college||one(calendarParticipant.event.colleges)} showAttendance={false} onClose={()=>setCalendarParticipantKey('')} actions={<div className="space-y-2"><p className="text-sm font-semibold">{name(calendarParticipant.athleteId)} · {calendarParticipant.status==='going'?'Going':'Recorded activity'}</p><button type="button" className="btn" onClick={()=>{setCalendarParticipantKey('');changeTab(eventIsPast(calendarParticipant.event,today)?'past':'mine');setLimit(Math.max(entries.length,5));setExpanded(participantKey(calendarParticipant))}}>{eventIsPast(calendarParticipant.event,today)?'View Event Summary':'View Event Preparation'} →</button></div>}/>}
 </WorkspaceTabs>
}
