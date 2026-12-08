/** Conservative annual-value mapping. All values are suggestions; never persisted before review. */
function parseSimpleOfferText(text, schools, selectedSchoolId=""){
  const fields={}, warnings=[], evidence={}, candidates={};
  const lines=text.replace(/\u00a0/g," ").replace(/[–—]/g,"-").split(/\r?\n/).map(x=>x.replace(/[ \t]+/g," ").trim()).filter(Boolean);
  const normalize=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  const normalized=" "+normalize(text)+" ";
  const matches=schools.filter(s=>normalize(s.name).length>=5&&normalized.includes(" "+normalize(s.name)+" "));
  // Prefer the longest name when a shorter school name is contained in it.
  const distinct=matches.filter(s=>!matches.some(other=>other.id!==s.id&&normalize(other.name)!==normalize(s.name)&&(" "+normalize(other.name)+" ").includes(" "+normalize(s.name)+" ")));
  let schoolId=selectedSchoolId|| (distinct.length===1?distinct[0].id:"");
  if(distinct.length>1||selectedSchoolId&&distinct.length===1&&distinct[0].id!==selectedSchoolId)warnings.push("The document mentions a different or multiple schools. Confirm the school before saving.");
  if(!schoolId)warnings.push("Choose the school for this offer.");
  const annual=/\b(?:annual(?:ly)?|per (?:academic )?year|full (?:academic )?year|academic year|yearly|for the year)\b/i;
  const term=/\b(?:per (?:semester|term|quarter|credit|month)|semester|quarter|fall|spring|summer|monthly|one.time|four.year|4.year|total over|multi.year)\b/i;
  const conditional=/\b(?:potential|estimated eligibility|up to|may qualify|may receive|if eligible|not guaranteed|eligible for|conditional|maximum|subject to|could receive|not included|not awarded|pending|optional|additional available|example|illustrative)\b/i;
  const docAnnual=annual.test(text)&&!term.test(text);
  const patterns=[
    ["annual_cost",/^(?:total (?:estimated )?(?:annual )?(?:cost(?: of attendance)?|expenses|charges)|(?:estimated )?(?:annual )?cost of attendance|annual (?:school )?cost|(?:estimated )?total annual (?:cost|expenses)|total cost of attendance)\b/i],
    ["combined_aid",/^(?:total (?:annual )?(?:scholarships? (?:and|&) grants?|grants? (?:and|&) scholarships?|gift aid|scholarship aid|scholarships?|non.rep(?:ayable)? aid)|(?:annual )?scholarships? (?:and|&) grants?|(?:annual )?gift aid)\b/i],
    ["tuition_fees",/^(?:annual )?tuition (?:and|&) (?:mandatory )?fees\b/i],
    ["housing_meals",/^(?:annual )?(?:room (?:and|&) board|housing (?:and|&) meals|housing (?:and|&) food)\b/i],
    ["other_costs",/^(?:annual )?(?:other (?:costs|expenses)|total other expenses)\b/i],
    ["academic_aid",/^(?:annual )?(?:academic|merit(?:.based)?|presidential) (?:scholarship|award|aid|grant)s?\b/i],
    ["athletic_aid",/^(?:annual )?(?:athletic|softball|athletics) (?:scholarship|award|aid|grant)s?\b/i],
    ["other_grants",/^(?:total (?:annual )?other grants|other grants)\b/i],
    ["student_loans",/^(?:total (?:annual )?(?:student |federal )?loans|(?:annual )?student loans|(?:annual )?federal loans)\b/i],
    ["work_study",/^(?:annual )?(?:federal )?work.study\b/i],
    ["quoted_balance",/^(?:estimated )?(?:annual )?(?:remaining balance|amount due|balance due|net cost|net price|out.of.pocket cost|student balance)\b/i]
  ];
  for(let i=0;i<lines.length;i++){
    const line=lines[i];const rule=patterns.find(([,rx])=>rx.test(line));if(!rule)continue;
    const [key,rx]=rule;
    let tail=line.replace(rx,"").trim();
    let source=line;
    // A standalone adjacent numeric line is safe to present only if the label contains no amount.
    if(!/\d/.test(tail)&&i+1<lines.length&&/^\s*\$?\s*(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{2})?\s*$/.test(lines[i+1])){
      tail+=" "+lines[i+1];source+=" | "+lines[i+1];
    }
    const clean=tail.replace(/\b20\d{2}\s*(?:-|\/)\s*(?:20)?\d{2}\b/g,"").replace(/\b20\d{2}\b(?=\s+academic year)/gi,"");
    const numbers=[...clean.matchAll(/(?:\$\s*)?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?/g)];
    if(numbers.length!==1||conditional.test(source)||term.test(source)||!annual.test(source)&&!docAnnual||/[%()]/.test(clean)||/(?:^|\s)-\s*\$?\s*\d/.test(clean)){
      if(numbers.length)warnings.push("Review "+key.replace(/_/g," ")+": timing, conditions or multiple amounts are unclear.");
      continue;
    }
    // Reject unfamiliar qualifiers and loan-inclusive aid rows rather than guessing.
    const remainder=clean.replace(numbers[0][0],"").replace(/\b(?:annual(?:ly)?|per (?:academic )?year|full (?:academic )?year|academic year|yearly|for the year|USD|estimated|awarded|award|amount)\b/gi,"").replace(/[:=|$.,\s-]/g,"");
    if(remainder||key==="combined_aid"&&/\b(?:loans?|work.study)\b/i.test(source))continue;
    const value=Number(numbers[0][0].replace(/[$,\s]/g,""));if(!Number.isFinite(value)||value<0||value>10000000)continue;
    (candidates[key]??=[]).push({value,source});
  }
  for(const [key,rows] of Object.entries(candidates)){
    if(new Set(rows.map(r=>r.value)).size!==1||rows.length>1&&["academic_aid","athletic_aid","other_grants","student_loans","work_study"].includes(key)){
      warnings.push("Multiple values found for "+key.replace(/_/g," ")+". Enter the correct total manually.");continue;
    }
    fields[key]=rows[0].value;evidence[key]=rows[0].source;
  }
  const years=[...new Set([...text.matchAll(/\b(20\d{2})\s*-\s*(20\d{2}|\d{2})\s+(?:academic|school)\s+year\b/gi)].map(m=>m[1]+"–"+m[2].slice(-2)))];
  if(years.length===1)fields.cost_year=years[0];
  if(years.length>1)warnings.push("Multiple academic years appear. Confirm which year the amounts cover.");
  const dates=[];
  for(const line of lines){
    const m=line.match(/^(?:decision deadline|acceptance deadline|respond by|accept by|commitment deadline)\s*:?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})\s*\.?$/i);
    if(!m)continue;
    const a=m[1].includes("/")?m[1].split("/").map(Number):m[1].split("-").map(Number);
    const [y,mo,d]=m[1].includes("/")?[a[2],a[0],a[1]]:a;
    const dt=new Date(Date.UTC(y,mo-1,d));
    if(dt.getUTCFullYear()===y&&dt.getUTCMonth()===mo-1&&dt.getUTCDate()===d)dates.push(dt.toISOString().slice(0,10));
  }
  if(new Set(dates).size===1){fields.decision_deadline=dates[0];fields.deadline_kind="fixed";}
  if(new Set(dates).size>1)warnings.push("Multiple decision deadlines appear. Confirm the correct date.");
  if(["tuition_fees","housing_meals","other_costs","academic_aid","athletic_aid","other_grants"].some(k=>k in fields))fields.entry_method="itemized";
  else if("annual_cost" in fields||"combined_aid" in fields)fields.entry_method="summary";
  else if("quoted_balance" in fields)fields.entry_method="quoted";
  if("quoted_balance" in fields)warnings.push("Confirm whether the quoted balance includes loans or work-study. It is not automatically treated as net cost.");
  if(!Object.keys(evidence).length)warnings.push("No unambiguous annual financial amounts were identified. Use the extracted text to enter details manually.");
  return {schoolId,fields,evidence,warnings:[...new Set(warnings)]};
}


/** Read structured award sections, not general financial resource advertisements. */
export function parseOfferText(text, schools, selectedSchoolId=""){
 const clean=text.replace(/[\u200b-\u200d\ufeff]/g,"").replace(/\u00a0/g," ").replace(/[–—]/g,"-").replace(/,\s+(?=\d{3}\b)/g,",");
 const active=clean.split(/^\s*(?:supporting resources|additional costs\s*&\s*notes|payment options|other financial resources|disclaimer)\s*:?.*$/im)[0];
 const r=parseSimpleOfferText(active,schools,selectedSchoolId);
 const fields=r.fields,evidence=r.evidence,warnings=r.warnings.filter(w=>!w.startsWith("No unambiguous")&&!w.startsWith("Review "));
 const lines=active.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const annualHeader=/^(?:estimated\s+)?(?:annual|yearly)\s+costs?\b|^student financial aid estimate\b/i;
 const annualContext=lines.some(s=>annualHeader.test(s));
 const periods=[...active.matchAll(/(?:student financial aid estimate\s*\(|(?:estimated\s+)?(?:annual|yearly)\s+costs?\s*\(?)(20\d{2})\s*-\s*(20\d{2}|\d{2})/gi)];
 const yearValues=[...new Set(periods.map(m=>m[1]+"–"+m[2].slice(-2)))];
 if(yearValues.length===1)fields.cost_year=yearValues[0];else if(yearValues.length>1){delete fields.cost_year;warnings.push("Multiple cost years found. Confirm the applicable year.")}
 const estimate=/\bstudent financial aid estimate\b/i.test(active),unofficial=/\bunofficial\b.{0,45}\boffer\b/i.test(active);
 if(estimate||unofficial){fields.offer_type="estimate";warnings.push(unofficial?"Unofficial offer: amounts may change.":"Financial aid estimate: scholarship amounts may depend on eligibility, FAFSA, housing and enrollment.")}
 const offerDates=[...new Set([...active.matchAll(/(?:^|\s)Date:\s*(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/gim)].map(m=>{const y=+m[3],mo=+m[1],d=+m[2],dt=new Date(Date.UTC(y,mo-1,d));return dt.getUTCFullYear()===y&&dt.getUTCMonth()===mo-1&&dt.getUTCDate()===d?dt.toISOString().slice(0,10):""}).filter(Boolean))];
 // Accept explicitly dated email headers; never infer a year from a weekday-only header.
 const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
 for(const m of active.matchAll(/^\s*(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,\s*)?(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2}),?\s*(20\d{2}),?\s+\d{1,2}:?\d{2}\s*(?:AM|PM)\b/gim)){
  const y=+m[3],mo=months.indexOf(m[1].slice(0,3).toLowerCase()),d=+m[2],dt=new Date(Date.UTC(y,mo,d));
  if(dt.getUTCMonth()===mo&&dt.getUTCDate()===d)offerDates.push(dt.toISOString().slice(0,10));
 }
 const uniqueDates=[...new Set(offerDates)];
 if(uniqueDates.length===1)fields.offer_date=uniqueDates[0];
 else if(uniqueDates.length>1){delete fields.offer_date;warnings.push("Multiple offer dates found. Confirm manually.");}
 const ambiguous=/\b(?:up to|may qualify|may receive|maximum|potential|not awarded|not guaranteed|optional|example|per semester|per month|per term|four.year|4.year)\b/i;
 const rows=[];
 for(let i=0;i<lines.length;i++){
   let s=lines[i];
   // Join only wrapped scholarship/grant category lists; never join unrelated rows.
   if(/^scholarships?\s*(?:&|and)\s*grants?\s*\(/i.test(s)&&!s.includes(")")){
    let j=i+1;
    while(j<lines.length&&j<=i+5&&!s.includes(")")&&!/^(?:total|tuition|fees|room|housing|federal (?:work|stafford|direct)|estimated out)/i.test(lines[j]))s+=" "+lines[j++];
    if(s.includes(")"))i=j-1;
   }
   rows.push(s);
 }
 const collected=new Map();
 function add(k,v,s){if(!Number.isFinite(v)||v<0||v>10000000)return;const a=collected.get(k)||[];a.push({v,s});collected.set(k,a)}
 const patterns=[
 ["annual_cost",/^(?:estimated\s+)?total\s+(?:(?:annual|yearly)\s+)?cost(?: of attendance)?\s*:?$/i],
 ["tuition",/^tuition\s*:?$/i],["fees",/^fees\s*:?$/i],
 ["housing_meals",/^(?:room|housing)\s*(?:&|and)\s*(?:meals|board)\s*:?$/i],
 ["combined_aid",/^(?:total\s+scholarships?|scholarships?\s*(?:&|and)\s*grants?(?:\s*\([^)]*\))?)\s*:?$/i],
 ["academic_aid",/^academic scholarship(?:\s*\(GPA\))?\s*:?$/i],
 ["athletic_aid",/^athletic scholarship(?:\s*\([a-z ]{2,30}\))?\s*:?$/i],
 ["student_loans",/^federal\s+(?:stafford loans?|direct student loans?)(?:\s*\(must complete FAFSA and accept\))?\s*:?$/i],
 ["work_study",/^federal work[ -]?study(?:\s*\(if eligible\)\*?)?\s*:?$/i],
 ["quoted_balance",/^(?:estimated\s+out.of.pocket cost|remaining balance owed(?:\s+for\s+20\d{2}\s*-\s*20\d{2})?(?:\s+with FAFSA loan)?)\s*:?$/i]
 ];
 for(const s of rows){
   const m=s.match(/^(.+?)\s*(?::\s*|\s+-\s*|\s+)?\s*\$\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?\s*(\/year|per year|annually)?\s*\.?$/i);
   if(!m||ambiguous.test(s)||!annualContext&&!m[4]&&!/\b(?:annual|yearly)\b/i.test(m[1]))continue;
   const label=m[1].trim().replace(/[:\s-]+$/,"").trim();
   const rule=patterns.find(([,rx])=>rx.test(label));if(!rule)continue;
   const [key]=rule;add(key,Number(m[2].replace(/,/g,"")+(m[3]?"."+m[3]:"")),s);
 }
 for(const [k,arr] of collected){
   if(new Set(arr.map(x=>x.v)).size!==1||arr.length>1&&["academic_aid","athletic_aid","student_loans","work_study","tuition","fees"].includes(k)){delete fields[k];delete evidence[k];warnings.push("Conflicting or repeated "+k.replace(/_/g," ")+". Confirm manually.");continue}
   if(k==="tuition"||k==="fees")continue;
   if(k in fields&&fields[k]!==arr[0].v){delete fields[k];delete evidence[k];warnings.push("Conflicting "+k.replace(/_/g," ")+" amounts. Confirm manually.");continue}
   fields[k]=arr[0].v;evidence[k]=arr[0].s;
 }
 const tuition=collected.get("tuition"),fees=collected.get("fees");
 if(tuition?.length===1&&fees?.length===1){fields.tuition_fees=tuition[0].v+fees[0].v;evidence.tuition_fees=tuition[0].s+" + "+fees[0].s}
 if(fields.tuition_fees!=null&&fields.housing_meals!=null&&fields.annual_cost!=null){
   const subtotal=fields.tuition_fees+fields.housing_meals;
   if(Math.abs(subtotal-fields.annual_cost)>.01)warnings.push("Tuition, fees and housing total $"+subtotal.toLocaleString("en-US")+", but the school reports $"+fields.annual_cost.toLocaleString("en-US")+". Check the difference; the reported total is preserved.");
 }
 // Narrative institutional scholarship offer: capture only the explicitly renewable institutional amount.
 const award=[...active.replace(/\s+/g," ").matchAll(/\btotal renewable amount of institutional scholarship aid\s*(?:\([^)]{0,160}\))?\s*(?:will be|is|of)\s*\$\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?\s+starting in the academic school year\b/gi)];
 if(award.length===1&&/\b(?:awarded a scholarship|pleased to offer you a scholarship)\b/i.test(active)&&fields.combined_aid==null){
   fields.combined_aid=Number(award[0][1].replace(/,/g,"")+(award[0][2]?"."+award[0][2]:""));fields.offer_type="written";evidence.combined_aid=award[0][0];warnings.push("Renewable institutional scholarship only. Confirm annual renewal and any additional awards separately.");
 }
 if(fields.student_loans!=null&&/must complete FAFSA and accept/i.test(evidence.student_loans||""))warnings.push("Student loan requires FAFSA completion and acceptance; it is not scholarship aid.");
 if(fields.work_study!=null&&/if eligible/i.test(evidence.work_study||"")){warnings.push("Work-study is conditional on eligibility and earned employment; it is not guaranteed aid.");fields.aid_conditions="Work-study is conditional on eligibility and earned employment."}
 if(fields.quoted_balance!=null){
   fields.quote_basis="unknown";
   const net=fields.annual_cost!=null&&fields.combined_aid!=null?fields.annual_cost-fields.combined_aid:null;
   if(/with FAFSA loan/i.test(evidence.quoted_balance||""))fields.quote_basis="financed";
   else if(net!=null&&fields.student_loans!=null&&fields.work_study!=null&&Math.abs(net-fields.student_loans-fields.work_study-fields.quoted_balance)<.01){fields.quote_basis="financed";warnings.push("Quoted balance matches net cost after loans and work-study. Confirm the school's financing assumptions.")}
 }
 // Retain source-stated conditions and keep additional expenses separate from school totals.
 const scope=[],conditions=[],renewal=[];
 const full=clean.replace(/\s+/g," ");
 const disclaimer=full.match(/\b(?:all (?:numbers|amounts)|(?:scholarship|award|financial aid) amounts) (?:are )?subject to change[^.!?]{0,350}[.!?]?/i);
 if(disclaimer)conditions.push(disclaimer[0]);
 const unofficialBasis=full.match(/\bthis unofficial offer is based on[^.!?]{0,250}[.!?]?/i);
 if(unofficialBasis)conditions.push(unofficialBasis[0]);
 if(unofficial)conditions.push("Unofficial offer; amounts may change.");
 if(fields.student_loans!=null&&/must complete FAFSA and accept/i.test(evidence.student_loans||""))conditions.push("Student loan requires FAFSA completion and acceptance.");
 const increase=full.match(/\b(?:tuition|room(?:\/board| and board)|housing|costs?)\b[^.!?]{0,100}?\b(?:subject to|may experience|may increase by)\s+(?:an?\s+)?\d+(?:\.\d+)?\s*(?:-\s*\d+(?:\.\d+)?)?%\s*(?:increase)?[^.!?]{0,120}[.!?]?/i);
 if(increase){scope.push(increase[0]);warnings.push("The document states a possible cost increase. The recorded amounts have not been increased.")}
 if(fields.tuition_fees!=null&&fields.housing_meals!=null&&fields.annual_cost!=null){
  const subtotal=fields.tuition_fees+fields.housing_meals+(fields.other_costs||0);
  if(Math.abs(subtotal-fields.annual_cost)>.01)scope.push("Itemized costs total $"+subtotal.toLocaleString("en-US")+"; school-reported total is $"+fields.annual_cost.toLocaleString("en-US")+". Reported total preserved; confirm the discrepancy.");
 }
 if(award.length===1){
  const terms=active.match(/the athletic scholarship conditions of the agreement are as follows[.:]?\s*([\s\S]{0,4000}?)(?=\bwhen you are ready to accept|\bif you have any questions|$)/i);
  if(terms?.[1]?.trim())renewal.push(terms[1].replace(/[ \t]+/g," ").replace(/\s+(?=\d+\.\s)/g,"\n").replace(/\s+(?=[A-Z][a-zA-Z ]{2,70} shall:)/g,"\n\n").trim().slice(0,1400));
 }

 // Supporting resources are opportunities, not awarded aid. Retain explicit grant descriptions only.
 const resourceText=clean.match(/^\s*supporting resources\s*:?\s*([\s\S]*)/im)?.[1];
 if(award.length===1&&resourceText){
  const resourceRows=resourceText.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  const candidates=[];
  for(let i=0;i<resourceRows.length;i++){
   if(!/^(?:campus visit grant|(?:ACT\s*\/\s*SAT|SAT\s*\/\s*ACT)(?: scores| grant)?|warrior grant)$/i.test(resourceRows[i]))continue;
   let section=resourceRows[i];
   for(let j=i+1;j<Math.min(i+5,resourceRows.length);j++){
    if(/^(?:campus visit grant|ACT\s*\/\s*SAT|federal|outside scholarships|veterans|work study)/i.test(resourceRows[j]))break;
    section+=" "+resourceRows[j];
    if(/\$\s*[\d,]+\s*(?:\/\s*year|per year)\b/i.test(resourceRows[j]))break;
   }
   const perYear=section.match(/\$\s*([\d,]+)\s*(?:\/\s*year|per year)\b/i);
   if(perYear)candidates.push(resourceRows[i]+": $"+perYear[1]+"/year, eligibility or award confirmation required.");
  }
  if(candidates.length){conditions.push("Potential additional grants (not included automatically in awarded aid): "+[...new Set(candidates)].join(" "));warnings.push("Supporting grant opportunities found. Confirm eligibility and whether already included before adding to awarded aid.");}
 }
 const books=[...clean.matchAll(/\bbooks and supplies\s*[≈~:]?\s*\$\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?\s+per semester\b/gi)];
 if(books.length===1){
   const amount=Number(books[0][1].replace(/,/g,"")+(books[0][2]?"."+books[0][2]:""));
   if(Number.isFinite(amount)&&amount>=0&&amount<=5000000){
     scope.push("Books and supplies: approximately $"+amount.toLocaleString("en-US")+" per semester, listed separately. For two semesters, $"+(amount*2).toLocaleString("en-US")+" per year if not included in the reported cost.");
     // This is a reviewable suggestion, not an alteration of the reported cost.
     fields.additional_annual_expenses=amount*2;evidence.additional_annual_expenses=books[0][0]+" (two semesters assumed; verify not already included)";
     warnings.push("Additional expenses assume two semesters and that books are not already included. Adjust or clear the amount if needed.");
   }
 }
 if(/actual amounts may vary based on FAFSA results,\s*housing,\s*and enrollment status/i.test(clean))conditions.push("Financial aid is estimated; actual amounts may vary based on FAFSA results, housing and enrollment status.");
 if(fields.aid_conditions)conditions.push(fields.aid_conditions);
 const offCampus=clean.replace(/\s+/g," ").match(/\b(?:students|student)[^.!?]{0,150}?\b(?:live|living)\s+off campus\s+before reaching\s+(\d+)\s+credits[^.!?]{0,90}?\b(?:financial aid|aid)\s+reduced by\s+\$\s*([\d,]+)\s*\/\s*year\b/i);
 if(offCampus){renewal.push("Students approved to live off campus before reaching "+offCampus[1]+" credits will have their financial aid reduced by $"+offCampus[2]+"/year.");}
 if(scope.length)fields.cost_scope=scope.join(" ").slice(0,1500);
 if(conditions.length)fields.aid_conditions=[...new Set(conditions)].join(" ").slice(0,1500);
 if(renewal.length)fields.renewal_terms=renewal.join("\n\n").slice(0,1500);

 if(/\b(?:unofficial|estimate of financial aid eligibility)\b/i.test(active))warnings.push("Review estimate conditions in the original document.");
 if(["tuition_fees","housing_meals","academic_aid","athletic_aid","other_costs","other_grants"].some(k=>k in fields))fields.entry_method="itemized";
 else if("annual_cost" in fields||"combined_aid" in fields)fields.entry_method="summary";
 else if("quoted_balance" in fields)fields.entry_method="quoted";
 if(!Object.keys(evidence).length)warnings.push("No unambiguous annual financial amounts were identified. Use the extracted text to enter details manually.");
 // Preserve existing conservative warnings for amounts that remain unfilled.
 for(const w of r.warnings){if(w.startsWith("Review ")){const key=w.match(/^Review (.*?):/)?.[1]?.replace(/ /g,"_");if(!key||!(key in fields))warnings.push(w)}}
 return {...r,fields,evidence,warnings:[...new Set(warnings)]};
}

export function readableOfferText(text){
 const words=String(text).match(/\b[a-zA-Z]{3,}\b/g)||[];
 const chars=String(text).replace(/\s/g,'');
 const common=words.filter(w=>/^(?:the|and|for|you|your|with|from|this|that|will|are|have|not|school|year|cost|aid|scholarship|tuition|university|offer|student|academic|financial|annual|total)$/i.test(w)).length;
 return words.length>=5&&common>=2&&words.join('').length>=chars.length*.35;
}
