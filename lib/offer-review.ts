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
 const extra=known(o.additional_annual_expenses);
 const adjustedNet=net===null||extra===null?null:net+extra;
 const adjustedFourYear=adjustedNet===null?null:adjustedNet*4;
 const coverage=total!==null&&total>0&&aid!==null?aid/total*100:null;
 const warnings:string[]=[];
 if(total!==null&&itemCost!==null&&Math.abs(total-itemCost)>.01)warnings.push('Reported total differs from itemized costs.');
 if(aid!==null&&itemAid!==null&&Math.abs(aid-itemAid)>.01)warnings.push('Reported aid differs from itemized aid.');
 if(total!==null&&aid!==null&&aid>total)warnings.push('Scholarships exceed reported cost. Check cost scope.');
 if(quoted!==null&&net!==null&&o.quote_basis==='net'&&Math.abs(quoted-net)>.01)warnings.push('Quoted net cost differs from calculated net cost.');
 if(quoted!==null&&net!==null&&o.quote_basis==='financed'&&loans!==null&&work!==null&&Math.abs(quoted-Math.max(0,net-loans-work))>.01)warnings.push('Quoted balance differs from calculated balance.');
 return {total,aid,net,coverage,quoted,loans,work,extra,adjustedNet,adjustedFourYear,fourYear:net===null?null:net*4,afterLoans:net===null||loans===null?null:Math.max(0,net-loans),afterResources:net===null||loans===null||work===null?null:Math.max(0,net-loans-work),warnings};
}
export function offerStageWithoutRecord(schools:any[],offers:any[]){
 const ids=new Set(offers.map(o=>String(o.college_id)));
 return schools.filter(s=>!s.archived_at&&['offer','decision'].includes(String(s.status||'').trim().toLowerCase())&&!ids.has(String(s.college_id)));
}
export function deadlineRows(offers:any[],today:string){
 return offers.filter(o=>['received','considering'].includes(String(o.status||'').toLowerCase())).map(o=>({...o,deadlineStatus:o.deadline_kind==='none'?'No fixed deadline':!o.decision_deadline?'Not recorded':o.decision_deadline<today?'Past deadline':o.decision_deadline===today?'Due today':'Upcoming'})).sort((a,b)=>String(a.decision_deadline||'9999-12-31').localeCompare(String(b.decision_deadline||'9999-12-31')));
}

export function changeOfferEntryMethod(o:any,method:string){
 if(method===o.entry_method)return o;
 const t=offerTotals(o);
 // Preserve reported amounts and itemized source values on mode changes.
 return {...o,entry_method:method,...(method!=='itemized'?{annual_cost:t.total,combined_aid:t.aid}:{annual_cost:redundantReportedTotal(o,'annual_cost',COST_FIELDS)?null:o.annual_cost,combined_aid:redundantReportedTotal(o,'combined_aid',AID_FIELDS)?null:o.combined_aid})};
}
export function sortOffersByRank(a:any,b:any,ranks:Record<string,number>){
 const name=(o:any)=>(Array.isArray(o.colleges)?o.colleges[0]:o.colleges)?.name||'';
 return (ranks[a.college_id]??9999)-(ranks[b.college_id]??9999)||name(a).localeCompare(name(b));
}
export function offerAcademicYears(today:string,existing?:string|null){
 const year=Number(today.slice(0,4))||new Date().getFullYear();
 const years=Array.from({length:12},(_,i)=>{const y=year-4+i;return y+'–'+String(y+1).slice(-2)});
 return existing&&!years.includes(existing)?[existing,...years]:years;
}

function redundantReportedTotal(o:any,key:string,fields:readonly string[]){
 const item=sumKnown(o,fields);
 return item!==null&&o[key]!=null&&o[key]!==''&&Number.isFinite(Number(o[key]))&&Math.abs(Number(o[key])-item)<.01;
}
export function editOfferAmount(o:any,key:string,value:any){
 const next={...o,[key]:value};
 // A matching reported total must not freeze an edited detailed breakdown.
 if(o.entry_method==='itemized'){
 if((COST_FIELDS as readonly string[]).includes(key)&&redundantReportedTotal(o,'annual_cost',COST_FIELDS))next.annual_cost=null;
 if((AID_FIELDS as readonly string[]).includes(key)&&redundantReportedTotal(o,'combined_aid',AID_FIELDS))next.combined_aid=null;
 }
 return next;
}

export function parseOfferAmount(input:string):string|null{
 const raw=input.replace(/[$,\s]/g,'');
 if(raw==='')return '';
 if(!/^\d*(?:\.\d{0,2})?$/.test(raw)||!Number.isFinite(Number(raw))||Number(raw)>10000000)return null;
 return raw;
}
export function formatOfferAmount(value:unknown):string{
 if(value==null||value==='')return '';
 const n=Number(value);
 return Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:2}):String(value);
}
export function shouldPromptOfferEntry(previous:string,next:string,hasRecord:boolean,archived:boolean){
 return next==='Offer'&&previous!=='Offer'&&!hasRecord&&!archived;
}

export function offerImportChoices(existing:any,fields:Record<string,any>){
 if(!existing)return [];
 const totals=offerTotals(existing);
 return Object.entries(fields).filter(([key,value])=>key!=='entry_method'&&value!=null&&value!=='').map(([key,value])=>{
  const current=key==='annual_cost'?totals.total:key==='combined_aid'?totals.aid:existing[key];
  return {key,current:current??null,value,same:current!=null&&current!==''&&String(current)===String(value)};
 }).filter(x=>!x.same);
}
export function applyOfferImportChoice(draft:any,key:string,value:any){
 return {...draft,[key]:value};
}
export function offerComparisonWarnings(offers:any[]){
 if(offers.length<2)return [];
 const years=new Set(offers.map(o=>o.cost_year).filter(Boolean));
 const warnings:string[]=[];
 if(years.size>1||offers.some(o=>!o.cost_year))warnings.push('Cost academic years differ or are missing. These offers may not reflect the same enrollment year.');
 if(offers.some(o=>offerTotals(o).extra===null))warnings.push('Additional annual expenses are unknown for one or more schools. Adjusted costs may not be directly comparable.');
 return warnings;
}
export function offerQuoteLabel(basis:any){
 return basis==='financed'?'Quoted balance includes loans or work-study':basis==='net'?'Quoted balance excludes financing':'Quoted balance financing not confirmed';
}

export function effectiveOfferImportValue(offer:any,key:string){
 return key==='annual_cost'?offerTotals(offer).total:key==='combined_aid'?offerTotals(offer).aid:offer[key]??null;
}
function sameImportValue(a:any,b:any){
 return String(a??'')===String(b??'');
}
export function offerImportSelection(draft:any,key:string,current:any,imported:any){
 const value=effectiveOfferImportValue(draft,key);
 return sameImportValue(value,current)?'existing':sameImportValue(value,imported)?'imported':'edited';
}
export function keepOfferImportValue(draft:any,existing:any,key:string){
 const restored=applyOfferImportChoice(draft,key,existing[key]??null);
 const original=effectiveOfferImportValue(existing,key);
 // Restore the original raw total (including null) when the breakdown still yields it.
 // If other edits changed the breakdown, explicitly restore the known original total.
 if((key==='annual_cost'||key==='combined_aid')&&original!==null&&!sameImportValue(effectiveOfferImportValue(restored,key),original)){
  return applyOfferImportChoice(restored,key,original);
 }
 return restored;
}

export function applyNewOfferInformation(draft:any,existing:any,fields:Record<string,any>){
 let next={...draft};
 for(const {key,current,value} of offerImportChoices(existing,fields)){
  if(!sameImportValue(current,null)||!sameImportValue(effectiveOfferImportValue(next,key),null))continue;
  const candidate=applyOfferImportChoice(next,key,value);
  const before=offerTotals(next),after=offerTotals(candidate);
  // Filling blanks must not change already-known totals, net cost or coverage.
  if(['total','aid','net','coverage'].some(k=>(before as any)[k]!=null&&(before as any)[k]!== (after as any)[k]))continue;
  next=candidate;
 }
 return next;
}
export function offerHistoryRows(current:any,revisions:any[]){
 const sorted=revisions.filter(r=>r.offer_id===current.id).slice().sort((a,b)=>String(b.recorded_at).localeCompare(String(a.recorded_at)));
 const keys=['offer_type','offer_date','cost_year','status','deadline_kind','decision_deadline','entry_method','quote_basis','annual_cost','combined_aid',...COST_FIELDS,...AID_FIELDS,'additional_annual_expenses','quoted_balance','student_loans','work_study','cost_scope','aid_conditions','renewal_terms','athletic_opportunity','academic_notes','notes'];
 return sorted.map((r,i)=>{
  const old=r.snapshot,newer=i===0?current:sorted[i-1].snapshot;
  if(!old||!newer)return {...r,changes:[],financial:[],available:false};
  const a=offerTotals(old),b=offerTotals(newer);
  const financial=['total','aid','net','coverage','adjustedNet'].map(key=>({key,from:(a as any)[key],to:(b as any)[key]})).filter(x=>!sameImportValue(x.from,x.to));
  const changes=keys.map(key=>({key,from:old[key]??null,to:newer[key]??null})).filter(x=>!sameImportValue(x.from,x.to));
  return {...r,changes,financial,available:true};
 });
}

export function offerTypeLabel(value:any){
 return ({verbal:'Verbal Offer',written:'Written Offer',estimate:'Financial Aid Estimate',final:'Final Award'} as Record<string,string>)[String(value)]||'Not recorded';
}
export function offerStatusLabel(value:any){
 return ({received:'Received',considering:'Considering',accepted:'Accepted',declined:'Declined',withdrawn:'Withdrawn'} as Record<string,string>)[String(value)]||'Not recorded';
}
export function offerAffordability(o:any,budget:number,loan:number){
 const t=offerTotals(o);
 const cost=t.adjustedNet??t.net;
 const remaining=cost===null||!Number.isFinite(budget)||budget<0||!Number.isFinite(loan)||loan<0?null:Math.max(0,cost-loan);
 return {cost,remaining,gap:remaining===null?null:Math.max(0,remaining-budget),expensesKnown:t.extra!==null};
}
export function offerSpecificConsiderations(offers:any[]){
 if(offers.length<2)return [];
 const name=(o:any)=>(Array.isArray(o.colleges)?o.colleges[0]:o.colleges)?.name||'School';
 const rows=[];
 if(new Set(offers.map(o=>o.cost_year).filter(Boolean)).size>1||offers.some(o=>!o.cost_year))rows.push({title:'Different or missing academic years',detail:offers.map(o=>name(o)+': '+(o.cost_year||'Not recorded')).join(' · ')+'. Costs may not reflect the same enrollment year.'});
 const unknown=offers.filter(o=>offerTotals(o).extra===null);
 if(unknown.length)rows.push({title:'Additional expenses',detail:'Not recorded for '+unknown.map(name).join(', ')+'. '+offers.filter(o=>offerTotals(o).extra!==null).map(o=>name(o)+': $'+Number(offerTotals(o).extra).toLocaleString('en-US')+'/year.').join(' ')+' Compare costs with the same expense scope.'});
 if(offers.some(o=>o.offer_type==='estimate'||o.offer_type==='verbal'||!o.offer_type))rows.push({title:'Award certainty',detail:offers.map(o=>name(o)+': '+offerTypeLabel(o.offer_type)).join(' · ')+'. Estimates and verbal offers may change; confirm award and renewal terms.'});
 for(const o of offers)for(const warning of offerTotals(o).warnings)rows.push({title:name(o),detail:warning});
 return rows;
}
