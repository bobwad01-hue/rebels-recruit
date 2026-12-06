export const COST_FIELDS=['tuition_fees','housing_meals','other_costs'] as const;
export const AID_FIELDS=['academic_aid','athletic_aid','other_grants'] as const;
function sumKnown(o:any,keys:readonly string[]){
 const values=keys.map(k=>o[k]);
 if(values.some(v=>v==null||v===''||!Number.isFinite(Number(v))||Number(v)<0))return null;
 return values.reduce((sum:number,v)=>sum+Number(v),0);
}
export function offerTotals(o:any){
 const total=sumKnown(o,COST_FIELDS),aid=sumKnown(o,AID_FIELDS);
 return {total,aid,net:total===null||aid===null?null:Math.max(0,total-aid)};
}
export function offerStageWithoutRecord(schools:any[],offers:any[]){
 const ids=new Set(offers.map(o=>String(o.college_id)));
 return schools.filter(s=>!s.archived_at&&['offer','decision'].includes(String(s.status||'').trim().toLowerCase())&&!ids.has(String(s.college_id)));
}
export function deadlineRows(offers:any[],today:string){
 return offers.filter(o=>['received','considering'].includes(String(o.status||'').toLowerCase())).map(o=>({...o,deadlineStatus:!o.decision_deadline?'Not recorded':o.decision_deadline<today?'Past deadline':o.decision_deadline===today?'Due today':'Upcoming'})).sort((a,b)=>String(a.decision_deadline||'9999-12-31').localeCompare(String(b.decision_deadline||'9999-12-31')));
}
