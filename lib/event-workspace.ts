export type EventTab='calendar'|'mine'|'find'|'past';
export function eventPrepCount(p:any){return [!!p?.conversation_reviewed,!!p?.video_ready,!!p?.target_coach_ids?.length,(p?.questions||[]).filter((q:string)=>q?.trim()).length>=3,!!p?.personal_goal?.trim()].filter(Boolean).length}
export function eventFollowupState(debrief:any,reminders:any[]){if(!debrief)return 'debrief';if(debrief.follow_up_needed&&!reminders.some(r=>r.reminder_kind==='event_followup'&&r.status==='completed'))return 'followup';return 'complete'}
export function eventStatus(row:any,statuses:Record<string,string>){return statuses[row.prepEventId]||statuses[row.id]||''}
export function eventPrepId(row:any){return row._source==='local'?row.id:row.prepEventId||null}
export function personalEvent(row:any,statuses:Record<string,string>,actor:string){const status=eventStatus(row,statuses);return status==='going'||(status!=='not_going'&&row._source==='local'&&row.created_by_user_id===actor&&!row.organization_id)}
export function eventIsPast(row:any,today:string){return String(row.date||'').slice(0,10)<today}
export function personalPastEvent(status:string,debrief:any,personallyAdded=false){return status==='going'||!!debrief||(personallyAdded&&status!=='not_going')}
export function eventSection(row:any,today:string,statuses:Record<string,string>,actor:string,debriefs:Record<string,any>){const id=eventPrepId(row),past=eventIsPast(row,today),mine=personalEvent(row,statuses,actor),status=eventStatus(row,statuses);return {mine:mine&&!past,past:past&&personalPastEvent(status,debriefs[id],mine),find:!past}}
export function eventNeedsFollowup(row:any,status:string,debrief:any,reminders:any[],personallyAdded=false){return personalPastEvent(status,debrief,personallyAdded)&&(/camp|visit|showcase|prospect|recruit/i.test(String(row.name||'')+' '+String(row.type||''))||!!debrief)&&eventFollowupState(debrief,reminders)!=='complete'}
export function pastEventLabel(status:string,debrief:any,reminders:any[],loaded=true){if(!loaded)return {label:'Follow-up status unavailable',tone:'neutral'};if(!debrief&&status==='not_going')return {label:'RSVP: Not Going',tone:'neutral'};const state=eventFollowupState(debrief,reminders);return state==='debrief'?{label:'Debrief needed',tone:'warning'}:state==='followup'?{label:'Follow-up needed',tone:'warning'}:{label:debrief?.follow_up_needed?'Follow-up complete':'Debrief complete · no follow-up needed',tone:'success'}}
export function matchEventSchool(row:any,schools:any[]){if(row.college_id)return schools.find(s=>s.id===row.college_id)||null;const norm=(s:any)=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();const hay=' '+norm(row.name)+' '+norm(row.location)+' ';const matches=schools.filter(s=>{const name=norm(s.name);return name.length>=8&&hay.includes(' '+name+' ')});return matches.length===1?matches[0]:null}
export function discoveryGroup(row:any,targets:Set<string>,fits:Record<string,any>,drive:any,maxMinutes:number){const school=row._college; const groups=['all'];if(school&&targets.has(school.id))groups.push('targets');const fit=school&&fits[school.id];if(fit&&!fit.pending&&fit.percent>=75&&fit.evaluated>=2&&fit.factors?.some((f:any)=>f.key==='division'&&f.matched))groups.push('matches');if(drive&&drive.minutes<=(maxMinutes||120))groups.push('near');if(row._source==='org'||row.organization_id)groups.push('organization');return groups}

export function text(v:any){return String(v||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()}export function divisionLabel(v:any){const s=text(v);if(!s)return '';if(/(^| )d( |ivision )?1( |$)|division i($| )|ncaa di($| )/.test(s))return 'DI';if(/(^| )d( |ivision )?2( |$)|division ii($| )|ncaa dii($| )/.test(s))return 'DII';if(/(^| )d( |ivision )?3( |$)|division iii($| )|ncaa diii($| )/.test(s))return 'DIII';if(s.includes('naia'))return 'NAIA';if(s.includes('juco')||s.includes('njcaa')||s.includes('junior college'))return 'JUCO';return String(v||'')}// Explicit event titles take priority over generic imported types and promotional descriptions.
function categoriesIn(value:any):string[]{
 const s=text(value),categories:string[]=[];
 if(/\b(pitchers?|pitching)\b/.test(s))categories.push('Pitching');
 if(/\b(catchers?|catching)\b/.test(s))categories.push('Catching');
 if(/\b(hitters?|hitting|offensive|offense|batting)\b/.test(s))categories.push('Hitting');
 if(/\bshowcases?\b/.test(s))categories.push('Showcases');
 if(/\bvisits?\b/.test(s))categories.push('Visits');
 if(/\b(prospect|prospects|elite camp|id camp|college camp|softball camp)\b/.test(s))categories.push('Prospect Camps');
 return categories;
}
export function eventCategories(r:any):string[]{
 for(const source of [r.name,r.type,r.description]){
  const categories=categoriesIn(source);
  if(categories.length)return categories;
 }
 return ['Other'];
}
// Retain the primary-category helper for existing consumers.
export function eventCategory(r:any){return eventCategories(r)[0]}
export function eventCategoryLabels(r:any){const categories=eventCategories(r);return categories[0]==='Other'?[String(r.type||'Other')]:categories}
export function monthText(date:string){if(!date)return '';const d=new Date(`${date}T12:00:00`);if(Number.isNaN(d.getTime()))return '';return `${d.toLocaleString('en-US',{month:'long'})} ${d.toLocaleString('en-US',{month:'short'})} ${d.getFullYear()}`.toLowerCase()}
export const SEARCH_EVENT_TYPES=['All Event Types','Prospect Camps','Pitching','Hitting','Catching','Showcases','Visits','Other'];

export function goingEventHistory(localRows:any[],auditRows:any[]){const one=(v:any)=>Array.isArray(v)?v[0]:v;const local=new Map<string,any>();for(const row of localRows){const event=one(row.events);if(event?.id)local.set(String(event.id),{...event,status:row.status,athleteEventId:row.id})}const seen=new Set<string>(),statuses:Record<string,string>={},fallback:any[]=[];for(const row of auditRows){const m=row.metadata||{},id=String(m.event_id||'');if(!id||seen.has(id))continue;seen.add(id);const linked=local.get(String(m.local_event_id||''));if(linked&&!linked.calendarEventId)linked.calendarEventId=id;const status=linked?.status||m.status;if(status==='going'||status==='not_going')statuses[id]=status;if(!m.local_event_id&&status==='going'&&m.event_name&&/^\d{4}-\d{2}-\d{2}$/.test(String(m.event_date||'')))fallback.push({id,name:m.event_name,date:m.event_date,type:'College Camp',status,_source:'org',historyOnly:true})}return {events:[...local.values(),...fallback],statuses}}
export function eventDivision(row:any){const school=Array.isArray(row.colleges)?row.colleges[0]:row.colleges;const exact=divisionLabel(row._college?.division||school?.division||row._division);if(exact)return exact;const s=text(row.name);if(/\bnaia\b/.test(s))return 'NAIA';if(/\b(juco|njcaa)\b/.test(s))return 'JUCO';if(/\b(d3|diii)\b/.test(s))return 'DIII';if(/\b(d2|dii)\b/.test(s))return 'DII';if(/\b(d1|di)\b/.test(s))return 'DI';return ''}
export function matchesEventFilters(row:any,f:{search:string;date:string;division:string;type:string;distance:string},today:string){const d=String(row.date||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;const base=new Date(today+'T12:00:00'),next=(n:number)=>{const t=new Date(base);t.setDate(t.getDate()+n);return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0')};const ym=(n:number)=>{const t=new Date(base.getFullYear(),base.getMonth()+n,1);return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')};if(f.date==='this_month'&&!d.startsWith(ym(0)))return false;if(f.date==='next_month'&&!d.startsWith(ym(1)))return false;if((f.date==='30'||f.date==='90')&&(d<today||d>next(Number(f.date))))return false;if((f.date==='last30'||f.date==='last90')&&(d>=today||d<next(-Number(f.date.slice(4)))))return false;if(f.date==='this_year'&&(d>=today||d.slice(0,4)!==today.slice(0,4)))return false;if(f.division!=='all'&&eventDivision(row)!==f.division)return false;if(f.type!=='All Event Types'&&!eventCategories(row).includes(f.type))return false;const q=text(f.search);const school=Array.isArray(row.colleges)?row.colleges[0]:row.colleges;return !q||text([row.name,row.type,row.location,row.description,row.calendarName,row.organizationName,school?.name,row._college?.name,eventDivision(row),...eventCategories(row),monthText(d)].join(' ')).includes(q)}

export function scopedRsvpStatus(row:any,localStatuses:Map<string,string>){const m=row.metadata||{},key=String(row.actor_user_id||'')+':'+String(m.local_event_id||'');return localStatuses.get(key)||String(m.status||'')}

// Interactions have no event_id. Only an explicit reminder link or the exact generated debrief text is evidence of association.
export function eventRecordedInteractions(event:any,debrief:any,reminders:any[],rows:any[]){
 const ids=new Set(reminders.filter(r=>r.event_id===event.id&&r.interaction_id).map(r=>String(r.interaction_id)));
 const notes=String(debrief?.what_happened||debrief?.meaningful_notes||'');
 const coaches=Array.isArray(debrief?.coaches_spoken_to)?debrief.coaches_spoken_to.join(', '):String(debrief?.coaches_spoken_to||'');
 const expected=notes.trim()?event.name+': '+notes+(coaches?' Coaches spoken with: '+coaches+'.':'')+(debrief?.follow_up_notes?' Follow-up: '+debrief.follow_up_notes:''):'';
 return rows.filter(r=>ids.has(String(r.id))||(expected&&event.college_id&&r.college_id===event.college_id&&r.type==='Event Debrief'&&String(r.note||'')===expected));
}
