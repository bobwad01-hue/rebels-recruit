export type PlanningStage='explore'|'connect'|'momentum'|'decide'|'committed';
const lower=(v:unknown)=>String(v||'').trim().toLowerCase();
const one=(v:any)=>Array.isArray(v)?v[0]:v;
export function localCalendarDay(timezone='America/Chicago',now=new Date()){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:validTimezone(timezone),year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const val=(key:string)=>parts.find(x=>x.type===key)?.value||'';
 return val('year')+'-'+val('month')+'-'+val('day');
}
function validTimezone(zone:string){try{new Intl.DateTimeFormat('en-US',{timeZone:zone});return zone}catch{return 'America/Chicago'}}
export function addCalendarDays(date:string,days:number){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}
export function calendarMonth(date:string){const start=date.slice(0,7)+'-01',d=new Date(start+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+1);return {start,end:addCalendarDays(d.toISOString().slice(0,10),-1)}}
export function planningOutcome(colleges:any[]=[],offers:any[]=[],interactions:any[]=[]){
 const active=colleges.filter(r=>!r.archived_at);
 const activeIds=new Set(active.map(r=>String(r.college_id||one(r.colleges)?.id||'')).filter(Boolean));
 const usable=offers.filter(o=>o.college_id&&activeIds.has(String(o.college_id))&&['received','considering','accepted'].includes(lower(o.status)));
 const rejected=new Set(offers.filter(o=>o.college_id&&['declined','withdrawn','rejected','rescinded','expired'].includes(lower(o.status))).map(o=>String(o.college_id)));
 const offerIds=new Set(active.filter(r=>['offer','decision'].includes(lower(r.status))&&!rejected.has(String(r.college_id))).map(r=>String(r.college_id)).filter(Boolean));
 for(const o of usable)if(lower(o.status)!=='accepted')offerIds.add(String(o.college_id));
 const committed=active.some(r=>lower(r.status)==='committed')||usable.some(o=>lower(o.status)==='accepted');
 const engaged=active.some(r=>['engaged','interested','visit/camp','recruiting interest'].includes(lower(r.status)));
 const stage:PlanningStage=committed?'committed':offerIds.size?'decide':engaged?'momentum':active.length||interactions.length?'connect':'explore';
 return {stage,offerCount:offerIds.size,offers:usable.filter(o=>lower(o.status)!=='accepted'),committed};
}
export const PLANNING_COPY:Record<PlanningStage,{title:string;detail:string}>={
 explore:{title:'Build your foundation',detail:'Explore schools, establish your preferences and learn what matters to you.'},
 connect:{title:'Build your recruiting relationships',detail:'Introduce yourself to the right coaches and record your conversations.'},
 momentum:{title:'Work your relationships',detail:'Maintain meaningful conversations, prepare for events and follow through on your plans.'},
 decide:{title:'Evaluate your options',detail:'Review offer details, confirm decision deadlines and evaluate academic, financial and softball fit.'},
 committed:{title:'Prepare for your next chapter',detail:'Focus on your recorded commitments, enrollment and transition plans.'}
};
export type HiddenMoves=Record<string,{mode:'dismiss'|'snooze';until?:number}>;
export function visibleRecruitingMoves<T extends {id:string}>(moves:T[],hidden:HiddenMoves={},now=Date.now()){return moves.filter(m=>{const h=hidden[m.id];return !h||(h.mode==='snooze'&&!!h.until&&h.until<=now)})}
export function normalizeTargetRanks(colleges:any[],ranks:Record<string,number>){return Object.fromEntries([...colleges].sort((a,b)=>(ranks[a.id]||999999)-(ranks[b.id]||999999)||String(one(a.colleges)?.name||'School').localeCompare(String(one(b.colleges)?.name||'School'))||String(a.id).localeCompare(String(b.id))).map((r,i)=>[r.id,i+1]))}
export const MONTHLY_GOAL_TITLES=['Add 5 new schools that fit my profile','Research 3 new programs','Contact 4 new coaches','Follow up with 3 existing relationships','Attend or plan 1 recruiting event','Review my School Fit Profile'];
export type MonthlyGoalProgress=Record<string,{count:number;target:number;detail:string}>;
export function monthlyGoalProgress({colleges=[],interactions=[],events=[],fitComplete=false,today=localCalendarDay()}:{colleges?:any[];interactions?:any[];events?:any[];fitComplete?:boolean;today?:string}):MonthlyGoalProgress {
 const {start,end}=calendarMonth(today);
 const date=(v:any)=>String(v||'').slice(0,10);
 const outbound=interactions.filter(x=>!String(x.initiated_by||'').toLowerCase().includes('coach')&&(/athlete/i.test(String(x.initiated_by||''))||/email sent|text sent|outgoing/i.test(String(x.type||''))));
 const exact=outbound.filter(x=>x.date&&(!x.date_precision||x.date_precision==='exact')&&date(x.date)<=today);
 const monthly=exact.filter(x=>date(x.date)>=start);
 const firstByCoach=new Map<string,string>();
 const uncertainCoaches=new Set(outbound.filter(x=>!x.date||x.date_precision&&x.date_precision!=='exact').map(x=>String(x.coach_id||'')).filter(Boolean));
 for(const x of exact){const id=String(x.coach_id||'');if(id&&(!firstByCoach.has(id)||date(x.date)<firstByCoach.get(id)!))firstByCoach.set(id,date(x.date))}
 const newCoaches=[...firstByCoach].filter(([id,d])=>d>=start&&!uncertainCoaches.has(id)).length;
 const followups=new Set(monthly.filter(x=>x.college_id&&exact.some(p=>p.college_id===x.college_id&&date(p.date)<date(x.date))).map(x=>x.college_id));
 const added=colleges.filter(x=>!x.archived_at&&date(x.created_at)>=start&&date(x.created_at)<=today).length;
 const planned=events.filter(x=>(x.rsvp||x.status)==='going'&&date(x.date)>=start&&date(x.date)<=end).length;
 const result:MonthlyGoalProgress={};
 const counts=[added,null,newCoaches,followups.size,planned,fitComplete?1:0],targets=[5,3,4,3,1,1];
 for(let i=0;i<counts.length;i++){const count=counts[i];if(count===null)continue;result[MONTHLY_GOAL_TITLES[i]]={count,target:targets[i],detail:i===5?(fitComplete?'Profile completed':'Profile not yet completed'):i===2?count+' of 4 first recorded coach contacts this month':i===3?count+' of 3 schools with recorded follow-up this month':i===4?count+' of 1 events marked Going this month':count+' of '+targets[i]+' recorded this month'}}
 return result;
}
export const DECISION_GOALS=['Review and compare scholarship offers','Confirm decision deadlines','Review academic and financial fit','Discuss playing opportunities with coaches','Review my top schools','Maintain communication with priority schools'];
export const COMMITMENT_GOALS=['Confirm enrollment requirements','Review scholarship renewal terms','Plan my college transition'];
export function goalsForStage(stage:PlanningStage,defaults:string[],prior:any[]=[]){
 const stageGoals=stage==='decide'?DECISION_GOALS:stage==='committed'?COMMITMENT_GOALS:defaults;
 const titles=[...new Set([...stageGoals,...prior.filter(x=>x?.done&&typeof x.title==='string').map(x=>x.title as string)])];
 return titles.map(title=>({title,done:!!prior.find(x=>x.title===title)?.done}));
}

export function isStageGoal(stage:PlanningStage,title:string){return (stage==='decide'?DECISION_GOALS:stage==='committed'?COMMITMENT_GOALS:MONTHLY_GOAL_TITLES).includes(title)}
