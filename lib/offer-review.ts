export const COST_FIELDS=['tuition_fees','housing_meals','other_costs'] as const;
export const AID_FIELDS=['academic_aid','athletic_aid','other_grants'] as const;
function sumKnown(o:any,keys:readonly string[]){
 const values=keys.map(k=>o[k]);
 if(values.some(v=>v==null||v===''||!Number.isFinite(Number(v))||Number(v)<0))return null;
 return values.reduce((sum:number,v)=>sum+Number(v),0);
}
export function offerTotals(o:any){
 const known=(v:any)=>v!=null&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
 const itemCost=sumKnown(o,COST_FIELDS),itemAid=sumKnown(o,AID_FIELDS);
 const total=known(o.annual_cost)??(o.entry_method==='itemized'||!o.entry_method?itemCost:null);
 const aid=known(o.combined_aid)??(o.entry_method==='itemized'||!o.entry_method?itemAid:null);
 const quoted=known(o.quoted_balance),loans=known(o.student_loans),work=known(o.work_study);
 const net=total!==null&&aid!==null?Math.max(0,total-aid):o.quote_basis==='net'?quoted:null;
 const coverage=total!==null&&total>0&&aid!==null?aid/total*100:null;
 const warnings:string[]=[];
 if(total!==null&&itemCost!==null&&Math.abs(total-itemCost)>.01)warnings.push('Reported total differs from itemized costs.');
 if(aid!==null&&itemAid!==null&&Math.abs(aid-itemAid)>.01)warnings.push('Reported aid differs from itemized aid.');
 if(total!==null&&aid!==null&&aid>total)warnings.push('Scholarships exceed reported cost. Check cost scope.');
 if(quoted!==null&&net!==null&&o.quote_basis==='net'&&Math.abs(quoted-net)>.01)warnings.push('Quoted net cost differs from calculated net cost.');
 if(quoted!==null&&net!==null&&o.quote_basis==='financed'&&loans!==null&&work!==null&&Math.abs(quoted-Math.max(0,net-loans-work))>.01)warnings.push('Quoted balance differs from calculated balance.');
 return {total,aid,net,coverage,quoted,loans,work,fourYear:net===null?null:net*4,afterLoans:net===null||loans===null?null:Math.max(0,net-loans),afterResources:net===null||loans===null||work===null?null:Math.max(0,net-loans-work),warnings};
}
export function offerStageWithoutRecord(schools:any[],offers:any[]){
 const ids=new Set(offers.map(o=>String(o.college_id)));
 return schools.filter(s=>!s.archived_at&&['offer','decision'].includes(String(s.status||'').trim().toLowerCase())&&!ids.has(String(s.college_id)));
}
export function deadlineRows(offers:any[],today:string){
 return offers.filter(o=>['received','considering'].includes(String(o.status||'').toLowerCase())).map(o=>({...o,deadlineStatus:o.deadline_kind==='none'?'No fixed deadline':!o.decision_deadline?'Not recorded':o.decision_deadline<today?'Past deadline':o.decision_deadline===today?'Due today':'Upcoming'})).sort((a,b)=>String(a.decision_deadline||'9999-12-31').localeCompare(String(b.decision_deadline||'9999-12-31')));
}
