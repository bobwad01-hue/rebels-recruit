import {interactionChronologyValue,interactionDatePrecision,isImportedHistory} from '@/lib/interaction-dates';
import {localCalendarDay,addCalendarDays} from '@/lib/recruiting-planning';
export type JourneyDatePreset='all'|'30'|'90'|'year'|'custom';
export const journeyCategory=(i:any)=>{const t=String(i.type||'').toLowerCase();return /video/.test(t)?'video':/offer|commit|milestone|signing|signed/.test(t)?'milestone':/camp|visit|event|showcase/.test(t)?'event':'communication'};
export const journeySource=(i:any)=>isImportedHistory(i)?'imported':i.source==='automatic'?'automatic':'manual';
export const journeyDirection=(i:any)=>String(i.initiated_by||'').toLowerCase();
const normalize=(v:unknown)=>String(v??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export type JourneySearchScope='all'|'relationships'|'subjects'|'content';
export type JourneySort='newest'|'oldest'|'relevance';
type Field={label:string;value:string;scope:Exclude<JourneySearchScope,'all'>|'metadata'};
const termsFor=(query:string)=>[...new Set(normalize(query).split(/\s+/).filter(Boolean))];
function fieldsFor(i:any,scope:JourneySearchScope):Field[]{
 const school=i.colleges||i.college,coach=i.college_coaches||i.coach,note=String(i.note||'').replace(/\s*\[Historical import key:[^\]]+\]/gi,'').trim();
 const fields:Field[]=[
 {label:'School',value:school?.name||i.college_name||'',scope:'relationships'},
 {label:'Coach',value:[coach?.first_name||i.coach_first_name,coach?.last_name||i.coach_last_name].filter(Boolean).join(' '),scope:'relationships'},
 {label:'Email subject',value:i.email_subject||i.gmail_intelligence?.subject||note.match(/(?:^|\n)Subject:\s*(.*?)(?=\s+Email Type:|\n|$)/i)?.[1]||'',scope:'subjects'},
 {label:'Message content',value:i.email_content||'',scope:'content'},
 {label:'Recorded notes',value:note,scope:'content'},
 {label:'Recorded summary',value:i.gmail_intelligence?.summary||'',scope:'content'},
 {label:'Activity details',value:[i.type,i.email_type,i.initiated_by,journeySource(i)].filter(Boolean).join(' · '),scope:'metadata'}];
 return fields.filter(f=>f.value&&(scope==='all'||f.scope===scope));
}
export function journeyMatch(i:any,query:string,scope:JourneySearchScope='all'){
 const terms=termsFor(query);if(!terms.length)return {matched:true,rank:0,evidence:[] as Field[]};
 const fields=fieldsFor(i,scope).map(f=>{const value=normalize(f.value);return {...f,terms:terms.filter(t=>value.includes(t))}}).filter(f=>f.terms.length);
 const covered=new Set(fields.flatMap(f=>f.terms));
 if(!terms.every(t=>covered.has(t)))return {matched:false,rank:0,evidence:[] as Field[]};
 const direct=new Set(fields.filter(f=>f.scope==='relationships').flatMap(f=>f.terms)),subject=new Set(fields.filter(f=>f.scope==='relationships'||f.scope==='subjects').flatMap(f=>f.terms));
 const rank=terms.every(t=>direct.has(t))?3:terms.every(t=>subject.has(t))?2:1;
 const remaining=new Set(terms),evidence:Field[]=[];
 for(const f of fields){if(!f.terms.some(t=>remaining.has(t)))continue;evidence.push(f);for(const t of f.terms)remaining.delete(t)}
 return {matched:true,rank,evidence};
}
export function journeySearch(i:any,query:string,scope:JourneySearchScope='all'){return journeyMatch(i,query,scope).matched}
function textRanges(value:string,query:string){
 const starts:number[]=[],ends:number[]=[];let hay='',offset=0;
 for(const char of value){const end=offset+char.length;for(const c of char.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase()){if(/[\p{L}\p{N}]/u.test(c)){hay+=c;for(let k=0;k<c.length;k++){starts.push(offset);ends.push(end)}}else if(hay&&!hay.endsWith(' ')){hay+=' ';starts.push(offset);ends.push(end)}}offset=end}
 const ranges:{start:number;end:number}[]=[];for(const term of termsFor(query)){let pos=hay.indexOf(term);while(pos!==-1){ranges.push({start:starts[pos],end:ends[pos+term.length-1]});pos=hay.indexOf(term,pos+term.length)}}
 ranges.sort((a,b)=>a.start-b.start||a.end-b.end);const merged:typeof ranges=[];for(const r of ranges){const last=merged[merged.length-1];if(last&&r.start<=last.end)last.end=Math.max(last.end,r.end);else merged.push({...r})}return merged;
}
export function journeyHighlight(value:string,query:string,excerpt=false){
 const text=String(value||'').replace(/\s+/g,' ').trim(),ranges=textRanges(text,query);
 if(!ranges.length)return [{text,match:false}];
 const first=ranges[0],start=excerpt?Math.max(0,first.start-55):0,end=excerpt?Math.min(text.length,Math.max(first.end+75,start+160)):text.length;
 const parts:{text:string;match:boolean}[]=[];let cursor=start;if(start>0)parts.push({text:'…',match:false});
 for(const r of ranges){if(r.end<=start||r.start>=end)continue;const a=Math.max(start,r.start),b=Math.min(end,r.end);if(a>cursor)parts.push({text:text.slice(cursor,a),match:false});parts.push({text:text.slice(a,b),match:true});cursor=b}
 if(cursor<end)parts.push({text:text.slice(cursor,end),match:false});if(end<text.length)parts.push({text:'…',match:false});return parts;
}
export function journeyBounds(preset:JourneyDatePreset,from:string,to:string,timezone?:string){const today=localCalendarDay(timezone);return preset==='30'?{from:addCalendarDays(today,-29),to:today}:preset==='90'?{from:addCalendarDays(today,-89),to:today}:preset==='year'?{from:today.slice(0,4)+'-01-01',to:today}:preset==='custom'?{from,to}:{from:'',to:''}}
export function journeyDateMatches(i:any,bounds:{from:string;to:string}){if(!bounds.from&&!bounds.to)return true;if(bounds.from&&bounds.to&&bounds.from>bounds.to)return false;const p=interactionDatePrecision(i);let start='',end='';if(p==='exact'&&i.date)start=end=String(i.date).slice(0,10);else if(p==='month'&&i.date_year&&i.date_month>=1&&i.date_month<=12){start=i.date_year+'-'+String(i.date_month).padStart(2,'0')+'-01';const next=new Date(Date.UTC(i.date_year,i.date_month,1)).toISOString().slice(0,10);end=addCalendarDays(next,-1)}else if(p==='year'&&i.date_year){start=i.date_year+'-01-01';end=i.date_year+'-12-31'}return !!start&&(!bounds.from||end>=bounds.from)&&(!bounds.to||start<=bounds.to)}
export function filterJourney(items:any[],filters:{query:string;school:string;coach:string;kind:string;type:string;source:string;direction:string;bounds:{from:string;to:string};sort:JourneySort;scope?:JourneySearchScope;categoryFor?:(row:any)=>string}){const ranks=new Map<any,number>();return items.filter(i=>(!filters.school||(i.colleges||i.college)?.id===filters.school)&&(!filters.coach||(i.college_coaches||i.coach)?.id===filters.coach)&&(filters.kind==='all'||(filters.categoryFor?filters.categoryFor(i):journeyCategory(i))===filters.kind)&&(!filters.type||i.type===filters.type)&&(!filters.source||journeySource(i)===filters.source)&&(!filters.direction||journeyDirection(i)===filters.direction)&&journeyDateMatches(i,filters.bounds)&&(()=>{const m=journeyMatch(i,filters.query,filters.scope);if(m.matched)ranks.set(i,m.rank);return m.matched})()).sort((a,b)=>{if(filters.sort==='relevance'){const relevance=(ranks.get(b)||0)-(ranks.get(a)||0);if(relevance)return relevance}const av=interactionChronologyValue(a),bv=interactionChronologyValue(b);if(av===-1&&bv!==-1)return 1;if(bv===-1&&av!==-1)return -1;const d=av-bv||String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id).localeCompare(String(b.id));return filters.sort==='oldest'?d:-d})}
