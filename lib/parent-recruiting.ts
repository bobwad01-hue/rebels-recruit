import type {PlanningStage} from '@/lib/recruiting-planning';
import {interactionChronologyValue} from '@/lib/interaction-dates';
export const DEFAULT_MONTHLY_GOALS=['Add 5 new schools that fit my profile','Research 3 new programs','Contact 4 new coaches','Follow up with 3 existing relationships','Attend or plan 1 recruiting event','Review my School Fit Profile'];
export const PARENT_FOCUS:Record<PlanningStage,{title:string;detail:string;action:string;href:string}>={
 explore:{title:'Explore & prepare',detail:'Help your athlete identify academic interests, school preferences and realistic recruiting options.',action:'Explore schools together',href:'/parent/discover'},
 connect:{title:'Build relationships',detail:'Encourage introductions and help organize recruiting information without contacting coaches for the athlete.',action:'Review Connections',href:'/parent/connections'},
 momentum:{title:'Build momentum',detail:'Support event logistics, meaningful conversations and timely follow-through.',action:'Review upcoming events',href:'/parent/events'},
 decide:{title:'Evaluate & Decide',detail:'Help compare academic fit, recorded scholarship details, annual costs and decision timelines. Let your athlete own the decision.',action:'Review school relationships',href:'/parent/connections'},
 committed:{title:'Prepare for college',detail:'Help confirm enrollment, scholarship renewal requirements and transition plans.',action:'Review Next Steps',href:'/parent/goals'}
};
export function recentDatedActivity(rows:any[],count=3){return rows.filter(r=>r.date&&(!r.date_precision||r.date_precision==='exact')).sort((a,b)=>interactionChronologyValue(b)-interactionChronologyValue(a)||String(b.created_at||'').localeCompare(String(a.created_at||''))).slice(0,count)}
export function headCoachFirst(a:any,b:any){const one=(v:any)=>Array.isArray(v)?v[0]:v;const x=one(a.college_coaches)||{},y=one(b.college_coaches)||{};const rank=(s:any)=>{const t=String(s||'').toLowerCase();return /head/.test(t)&&!/associate|assistant|asst/.test(t)?0:/associate/.test(t)?1:/assistant|asst/.test(t)?2:3};return rank(x.title)-rank(y.title)||String(x.last_name||'').localeCompare(String(y.last_name||''))}
export async function fetchParentPlan(athlete:string,preview=false){const q=new URLSearchParams({athlete,...(preview?{preview:'1'}:{})});const r=await fetch('/api/parent/recruiting-plan?'+q,{cache:'no-store'});if(!r.ok)throw Error('Shared recruiting plan unavailable.');return r.json()}
