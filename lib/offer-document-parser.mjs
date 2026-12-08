/** Conservative annual-value mapping. All values are suggestions; never persisted before review. */
export function parseOfferText(text, schools, selectedSchoolId=""){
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
