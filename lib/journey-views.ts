import {interactionChronologyValue,interactionDateLabel} from '@/lib/interaction-dates';
const one=(v:any)=>Array.isArray(v)?v[0]:v;
const typeOf=(r:any)=>String(r.type||'').replace(/^Imported\s+/i,'').trim().toLowerCase();
// Strip a verified school-name prefix only from explicit attendance notes.
function importedAttendanceNote(row:any){
 const note=String(row.note||'').trim(),name=String(one(row.colleges)?.name||'').trim();
 if(!name)return note;
 const prefix='Attended '+name+' ';
 return note.toLowerCase().startsWith(prefix.toLowerCase())?'Attended '+note.slice(prefix.length):note;
}
export function journeyMilestoneDateLabel(row:any){
 const label=interactionDateLabel(row);
 if(!/^\d{2}\/\d{2}\/\d{4}$/.test(label))return label;
 const [month,day,year]=label.split('/').map(Number);
 return new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(year,month-1,day)));
}
// Imported Other is intentionally classified only when its leading note explicitly records attendance.
export function journeyEventKind(row:any,completedEvent=false):'camp'|'visit'|'other'|null{
 const t=typeOf(row);
 if(/^(college camp|prospect camp|camp|clinic|softball clinic)$/.test(t))return 'camp';
 if(/^(campus visit|college visit|official visit|unofficial visit)$/.test(t))return 'visit';
 if(completedEvent){const name=String(row.name||'');if(/\b(campus|college|official|unofficial) visit\b/i.test(name))return 'visit';if(/\b(camp|clinic)\b/i.test(name))return 'camp';return 'other'}
 if(/^Imported Other$/i.test(String(row.type||''))){
  const note=importedAttendanceNote(row);
  if(/^(?:(?:college|prospect|softball|elite|recruiting) )?(?:camp|clinic) (?:attended|completed)\b/i.test(note)||/^Attended (?:a |the )?(?:(?:college|prospect|softball|elite|recruiting) )?(?:camp|clinic)\b/i.test(note))return 'camp';
  if(/^(?:campus|college|official|unofficial) visit (?:attended|completed|taken)\b/i.test(note)||/^(?:Attended|Completed) (?:a |the )?(?:campus|college|official|unofficial) visit\b/i.test(note))return 'visit';
 }
 if(/^(showcase|tournament|recruiting event)$/.test(t))return 'other';
 return null;
}
export function earliestDatedJourney(rows:any[]){return [...rows].filter(r=>interactionChronologyValue(r)>=0).sort((a,b)=>interactionChronologyValue(a)-interactionChronologyValue(b))[0]||null}
export function countJourneyEvents(rows:any[],events:any[],today:string){
 const completed=events.filter(e=>e.date&&String(e.date).slice(0,10)<=today);
 const keys=new Set(completed.map(e=>String(e.id)));
 const recorded=new Set<string>();
 for(const row of rows){const kind=journeyEventKind(row);if(!kind||row.date&&String(row.date).slice(0,10)>today)continue;
  if(row.date&&completed.some(e=>String(e.date).slice(0,10)===String(row.date).slice(0,10)&&journeyEventKind(e,true)===kind))continue;
  const date=interactionChronologyValue(row);recorded.add(kind+':'+(date>=0?date:String(row.id)));
 }
 return keys.size+recorded.size;
}
export function journeyActivityStyle(row:any){
 const t=typeOf(row);
 if(/^(offer received|scholarship offer|offer|verbal offer|written offer)$/.test(t))return 'offer';
 if(/^(committed|commitment|college commitment|signed|signing)$/.test(t))return 'commitment';
 if(/^(phone call|video call|coach call)$/.test(t))return 'call';
 if(journeyEventKind(row)||/camp|visit|event|showcase|tournament/.test(t))return 'event';
 if(/^(email received|coach replied|coach contacted me|coach response)$/.test(t)||String(row.initiated_by||'').toLowerCase()==='coach')return 'incoming';
 if(t==='email sent'||t==='thank you message')return 'outgoing';
 if(/video/.test(t))return 'video';
 return 'other';
}
export function isJourneyCoachResponse(r:any){return /^(email received|coach replied|coach response|coach contacted me)$/.test(typeOf(r))||(/^(phone call|video call|text|x\/twitter dm|instagram dm)$/.test(typeOf(r))&&String(r.initiated_by||'').toLowerCase()==='coach')}
export type JourneyMilestone={id:string;title:string;school:string;schoolId:string;dateLabel:string;row:any;href:string;kind:string;source:string};
export function deriveJourneyMilestones(activities:any[],offers:any[],events:any[],relationships:any[],today:string,truncated=false):JourneyMilestone[]{
 const label=journeyMilestoneDateLabel;
 activities=activities.filter(r=>!r.date||String(r.date).slice(0,10)<=today);
 const chronological=(a:any,b:any)=>{const x=interactionChronologyValue(a),y=interactionChronologyValue(b);return (x<0?Infinity:x)-(y<0?Infinity:y)||String(a.id||'').localeCompare(String(b.id||''))};
 const dated=(r:any,date:any)=>({...r,date:date||null,date_precision:date?'exact':'unknown',date_year:null,date_month:null});
 const result:JourneyMilestone[]=[];
 const add=(r:any,title:string,kind:string,source:string,href:string)=>{const s=one(r.colleges);result.push({id:kind+':'+String(r.id||r.college_id),title,school:s?.name||'General recruiting',schoolId:String(s?.id||r.college_id||''),dateLabel:label(r),row:r,href,kind,source})};
 function first(rows:any[],title:string,kind:string){const sorted=[...rows].sort(chronological);if(!sorted.length)return;const uncertain=truncated||sorted.some(r=>interactionChronologyValue(r)<0||r.date_precision==='month'||r.date_precision==='year');const r=sorted[0];add(r,(uncertain?'':'First ')+title,kind,/^Imported /i.test(String(r.type))?'Imported History':'Recorded interaction','/journey?interaction='+encodeURIComponent(r.id))}
 first(activities.filter(r=>/^(email sent|phone call|video call|text|x\/twitter dm|instagram dm|coach contacted me|email received)$/.test(typeOf(r))),'Recruiting Contact','contact');
 first(activities.filter(isJourneyCoachResponse),'Coach Response','response');
 for(const [kind,title] of [['camp','Prospect Camp'],['visit','Campus Visit']] as const){
  const recorded=activities.filter(r=>journeyEventKind(r)===kind||(kind==='camp'&&/^Imported Other$/i.test(String(r.type))&&/^Attended (?:a |the )?(?:campus|college|official|unofficial) visit and (?:(?:college|prospect|softball|elite|recruiting) )?(?:camp|clinic)\b/i.test(importedAttendanceNote(r)))).map(r=>({...r,_source:/^Imported Other$/i.test(String(r.type))?'Imported History':'Recorded interaction',_href:'/journey?interaction='+encodeURIComponent(r.id)}));
  const completed=events.filter(r=>journeyEventKind(r,true)===kind&&r.date&&String(r.date)<=today).map(r=>({...dated(r,r.date),_source:'Saved event debrief',_href:'/events/'+encodeURIComponent(r.id)+'/prep'}));
  const rows=[...recorded,...completed].sort(chronological);if(rows.length){const a=rows[0],uncertain=truncated||rows.some(r=>interactionChronologyValue(r)<0||r.date_precision==='month'||r.date_precision==='year');add(a,(uncertain?'':'First ')+title,kind,a._source,a._href)}
 }
 const offerRows=offers.filter(r=>!r.offer_date||String(r.offer_date)<=today).filter(r=>['verbal','written','final','estimate'].includes(String(r.offer_type||''))).map(r=>({...dated(r,r.offer_date),_source:r.offer_type==='estimate'?'Recorded financial estimate':'Recorded offer',_href:'/offers?school='+encodeURIComponent(r.college_id)}));
 const bySchool=new Map<string,any>();
 function addOffer(a:any){const id=String(one(a.colleges)?.id||a.college_id||'');if(!id)return;const old=bySchool.get(id);if(!old||chronological(a,old)<0)bySchool.set(id,a)}
 for(const a of activities.filter(r=>journeyActivityStyle(r)==='offer'))addOffer({...a,_source:'Recorded interaction',_href:'/journey?interaction='+encodeURIComponent(a.id)});
 for(const a of offerRows){if(a.offer_type==='estimate'){add(a,'Financial Aid Estimate','estimate',a._source,a._href);continue}addOffer(a)}
 const ordered=[...bySchool.values()].sort(chronological),uncertainOffer=truncated||ordered.some(r=>interactionChronologyValue(r)<0||r.date_precision==='month'||r.date_precision==='year');
 ordered.forEach((a,i)=>add(a,(i===0&&!uncertainOffer?'First ':'')+(typeOf(a)==='scholarship offer'?'Scholarship Offer':'Recruiting Offer'),'offer',a._source,a._href));
 for(const rel of relationships.filter(r=>!r.archived_at&&String(r.status||'').toLowerCase()==='committed')){
  const a=activities.filter(r=>journeyActivityStyle(r)==='commitment'&&String(one(r.colleges)?.id||r.college_id)===String(rel.college_id)).sort(chronological)[0];
  add(a||dated(rel,null),'College Commitment','commitment',a?'Recorded interaction':'Confirmed relationship stage',a?'/journey?interaction='+encodeURIComponent(a.id):'/colleges/'+encodeURIComponent(rel.college_id))
 }
 return result.sort((a,b)=>chronological(a.row,b.row));
}
export function journeySchoolGroups(activities:any[],relationships:any[]){
 const groups=new Map<string,any>();for(const r of relationships){const s=one(r.colleges);if(s?.id)groups.set(String(s.id),{school:s,relationship:r,rows:[]})}
 for(const a of activities){const s=one(a.colleges);if(!s?.id)continue;const id=String(s.id);if(!groups.has(id))groups.set(id,{school:s,relationship:null,rows:[]});groups.get(id).rows.push(a)}
 return [...groups.values()].map(g=>({...g,count:g.rows.length,replies:g.rows.filter(isJourneyCoachResponse).length,recent:Math.max(-1,...g.rows.map(interactionChronologyValue))})).sort((a,b)=>b.count-a.count||a.school.name.localeCompare(b.school.name));
}

export type JourneySchoolFilter='active'|'top'|'archived'|'all';
export type JourneySchoolSort='activity'|'recent'|'responses'|'rank'|'name';
export function defaultJourneySchoolSort(filter:JourneySchoolFilter):JourneySchoolSort{return filter==='top'?'rank':filter==='archived'?'recent':'activity'}
export function filterJourneySchools(groups:any[],filter:JourneySchoolFilter,sort:JourneySchoolSort,query:string,ranks:Record<string,number>){
 const rank=(g:any)=>ranks[String(g.school.id)]||Infinity;
 const byName=(a:any,b:any)=>String(a.school.name).localeCompare(String(b.school.name));
 return groups.filter(g=>g.school.name.toLowerCase().includes(query.trim().toLowerCase())&&(filter==='all'||filter==='archived'&&!!g.relationship?.archived_at||filter==='active'&&!!g.relationship&&!g.relationship.archived_at||filter==='top'&&!!g.relationship&&!g.relationship.archived_at&&rank(g)<=5)).sort((a,b)=>(sort==='name'?0:sort==='rank'?rank(a)-rank(b):sort==='recent'?b.recent-a.recent:sort==='responses'?b.replies-a.replies:b.count-a.count)||byName(a,b));
}
