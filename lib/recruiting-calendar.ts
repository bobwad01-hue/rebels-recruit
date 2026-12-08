export type CalendarCategory='appointment'|'event'|'team'|'task'|'reminder'|'offer'|'available';
export type ScheduleItem={id:string;title:string;date:string;endDate?:string;category:CalendarCategory;href?:string;detail?:string;startsAt?:string;endsAt?:string};
export const categories:Record<CalendarCategory,string>={appointment:'Appointments',event:'Recruiting Events',team:'Team Events',task:'Tasks',reminder:'Reminders',offer:'Offer Deadlines',available:'Available Events'};
export function dayKey(d:Date){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export function dateAt(day:string){return new Date(day+'T12:00:00')}
export function shiftDay(day:string,n:number){const d=dateAt(day);d.setDate(d.getDate()+n);return dayKey(d)}
export function calendarDays(day:string,view:'month'|'week'|'agenda'){
 const d=dateAt(day);
 if(view==='week'){const first=shiftDay(day,-d.getDay());return Array.from({length:7},(_,i)=>shiftDay(first,i))}
 if(view==='agenda')return Array.from({length:30},(_,i)=>shiftDay(day,i));
 const start=new Date(d.getFullYear(),d.getMonth(),1),end=new Date(d.getFullYear(),d.getMonth()+1,0);
 const first=shiftDay(dayKey(start),-start.getDay());
 return Array.from({length:Math.ceil((start.getDay()+end.getDate())/7)*7},(_,i)=>shiftDay(first,i))
}
export function moveCalendar(day:string,view:'month'|'week'|'agenda',n:number){
 const d=dateAt(day);
 return view==='month'?dayKey(new Date(d.getFullYear(),d.getMonth()+n,1)):shiftDay(day,n*(view==='week'?7:30))
}
export function scheduleForDay(items:ScheduleItem[],day:string){return items.filter(i=>i.date<=day&&(i.endDate||i.date)>=day).sort((a,b)=>(a.startsAt||'').localeCompare(b.startsAt||'')||a.title.localeCompare(b.title))}
export function uniqueSchedule(items:ScheduleItem[]){return [...new Map(items.filter(i=>/^\d{4}-\d{2}-\d{2}$/.test(i.date)&&i.title).map(i=>[i.id,i])).values()]}
export function dateInZone(value:string,zone:string){const parts=new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value));const part=(k:string)=>parts.find(p=>p.type===k)?.value||'';return part('year')+'-'+part('month')+'-'+part('day')}
export function exportCalendarItem(item:ScheduleItem){
 const clean=(s:string)=>s.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
 const date=(s:string)=>s.replace(/-/g,'');
 const instant=(s:string)=>new Date(s).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 const start=item.startsAt?'DTSTART:'+instant(item.startsAt):'DTSTART;VALUE=DATE:'+date(item.date);
 const end=item.startsAt&&item.endsAt?'DTEND:'+instant(item.endsAt):item.startsAt?'DTEND:'+instant(new Date(new Date(item.startsAt).getTime()+30*60000).toISOString()):'DTEND;VALUE=DATE:'+date(shiftDay(item.endDate||item.date,1));
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//RLTNL//Recruiting Calendar//EN','BEGIN:VEVENT','UID:'+clean(item.id)+'@rltnl.com','DTSTAMP:'+instant(new Date().toISOString()),start,end,'SUMMARY:'+clean(item.title),'END:VEVENT','END:VCALENDAR',''].join('\r\n')
}

// Event purpose is independent of its subscription or organization provenance.
export function calendarEventCategory(row:any):'event'|'team'{
 const title=String(row.name||'').toLowerCase(),type=String(row.type||'').toLowerCase();
 const teamTitle=/\b(team|club|organization)\s+(practice|workout|training|meeting|tournament|showcase|dinner|event)\b|\bpractice\b/;
 if(teamTitle.test(title)&&!/\b(college|university|prospect|camp|clinic|visit)\b/.test(title))return 'team';
 if(/\b(camp|clinic|prospect|visit|recruiting|college showcase)\b/.test(title))return 'event';
 if(/\b(camp|clinic|prospect|visit|recruiting)\b/.test(type))return 'event';
 if(teamTitle.test(type)||((row.organization_id||row.organizationId||row.team_id)&&/\btournament\b/.test(title+' '+type)))return 'team';
 return 'event';
}
export function athleteCalendarCategory(row:any,status:string,today:string,personal:boolean,recordedHistory=false):CalendarCategory|null{
 if(status==='not_going')return null;
 const category=calendarEventCategory(row),past=String(row.end_date||row.date||'').slice(0,10)<today;
 const scheduledTeam=category==='team'&&Boolean(row.team_id||row.allTeams===true||row.teamIds?.length);
 if(personal||status==='going'||scheduledTeam||past&&recordedHistory)return category;
 return past?null:'available';
}
export function calendarFilterValues(raw:unknown):CalendarCategory[]{
 const defaults=Object.keys(categories) as CalendarCategory[];
 return Array.isArray(raw)?defaults.filter(k=>raw.includes(k)):defaults;
}

// Opportunity overlays never create attendance records. Explicit committed identities win.
export function availableCalendarEvents(rows:any[],committedIds:Set<string>,today:string){
 const seen=new Set<string>();
 return rows.filter(row=>{const id=String(row.id||'');if(!id||seen.has(id)||committedIds.has(id)||String(row.end_date||row.date||'').slice(0,10)<today||calendarEventCategory(row)==='team')return false;seen.add(id);return true});
}
