import {normalizeJourneyStage} from './recruiting-journey';
type Row=Record<string,any>;
export function csvCell(value:unknown){
 const str=String(value??'');
 // Protect spreadsheet consumers from formula execution in text cells.
 const safe=typeof value==='string'&&/^[\s\u0000-\u001f]*[=+\-@]/.test(str)?"'"+str:str;
 return '"'+safe.replace(/"/g,'""')+'"';
}
export function summarizeRecruitingExport(id:string, data:Record<string,Row[]>){
 const mine=(key:string)=>(data[key]||[]).filter(r=>String(r.athlete_user_id)===id);
 const activeSchools=mine('schools').filter(r=>!r.archived_at&&!String(r.status||'').toLowerCase().includes('stop'));
 const schoolIds=new Set(activeSchools.map(r=>String(r.college_id||r.colleges?.id||'')));
 const activeCoaches=mine('coaches').filter(r=>!r.archived_at&&schoolIds.has(String(r.college_id||r.colleges?.id||'')));
 const comm=mine('interactions');
 return {schools:activeSchools.length,coaches:activeCoaches.length,offerStage:activeSchools.filter(r=>normalizeJourneyStage(r.status)==='Offer').length,
 sent:comm.filter(r=>r.type==='Email Sent').length,received:comm.filter(r=>r.type==='Email Received').length,other:comm.filter(r=>!['Email Sent','Email Received'].includes(r.type)).length,events:mine('events').length,
 open:mine('reminders').filter(r=>['open','snoozed','overdue'].includes(String(r.status||'').toLowerCase())).length+mine('tasks').filter(r=>String(r.status||'').toLowerCase()!=='completed').length};
}
