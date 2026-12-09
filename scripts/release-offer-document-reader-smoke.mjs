import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {parseOfferText,readableOfferText} from '../lib/offer-document-parser.mjs';
const schools=[{id:'m',name:'Midland University'},{id:'b',name:'Briar Cliff University'}];
let r=parseOfferText('Midland University\n2028-29 academic year\nTotal annual cost: $56,788\nTotal scholarships & grants: $31,750\nStudent loans: $5,500\nDecision deadline: 12/31/2026',schools);
assert.equal(r.schoolId,'m');assert.equal(r.fields.annual_cost,56788);assert.equal(r.fields.combined_aid,31750);assert.equal(r.fields.student_loans,5500);assert.equal(r.fields.decision_deadline,'2026-12-31');assert.equal(r.fields.cost_year,'2028–29');
r=parseOfferText('Fall semester / Spring semester\nAcademic scholarship $8,000 $8,000\nAthletic scholarship up to $10,000\nTotal aid $30,000\nAmount due $5,000',schools);
assert.deepEqual(r.evidence,{});
r=parseOfferText('Annual cost $25,000\nAnnual cost $26,000\nAnnual athletic scholarship $3,000\nAnnual athletic scholarship $3,000',schools,'b');
assert(!('annual_cost' in r.fields));assert(!('athletic_aid' in r.fields));
r=parseOfferText('Midland University\nAnnual cost: $56,788\nDecision deadline: 2/30/2027',schools,'b');assert.equal(r.schoolId,'b');assert(!r.fields.decision_deadline);assert(r.warnings.some(w=>w.includes('different')));
r=parseOfferText('Total annual cost: $50,000\nAnnual scholarships & grants: $20,000\nAnnual work-study: $1,500\nAnnual student loans: $5,500',schools);assert.equal(r.fields.annual_cost,50000);assert.equal(r.fields.work_study,1500);assert.equal(r.fields.student_loans,5500);assert.equal(r.fields.combined_aid,20000);
const ui=readFileSync('components/OffersWorkspace.tsx','utf8');const server=readFileSync('app/offers/page.tsx','utf8');const reader=readFileSync('lib/offer-document-reader.ts','utf8');
assert(ui.includes('await readOfferDocument(file,setReadProgress)'));assert(ui.includes('persistOffer(true)'));assert(ui.includes('extracted&&!reviewed&&!savedId'));assert(!ui.includes('/api/offers/extract'));assert(server.includes('ignoreDuplicates:documentOnly'));assert(server.includes('documentOnly&&existing'));assert(reader.includes('workerBlobURL:false'));assert(!reader.includes('https://'));
for(const file of ['pdf/pdf.mjs','pdf/pdf.worker.mjs','ocr/worker.min.js','ocr/tesseract.esm.min.js','ocr/lang/eng.traineddata.gz'])assert(existsSync('public/offer-reader-v1/'+file));
console.log('Offer reader: annual amounts, ambiguous terms, conflicting values, school confirmation, private local assets and document-only save contracts passed.');

const estimateDoc='Example University\nStudent Financial Aid Estimate (2029–2030)\nDate: 12/5/2026\nEstimated Annual Costs (29-30)\nTuition: $40,000\nFees: $1,000\nRoom & Meals - $12,000\nTotal Cost: $53,000\nEstimated Financial Aid\nScholarships & Grants (Academic, Athletic, Visit,\nAlumni Grant and other grants/\nscholarships) - $30,000\nFederal Work Study (if eligible)* - $2,000\nFederal Stafford Loans - $5,500\nTotal Aid: $37,500\nEstimated Out-of-Pocket Cost: $15,500/year\nThis represents remaining cost after scholarships, grants, and loans.\nAdditional Costs & Notes\nBooks and supplies ≈ $400 per semester\n2028-2029 FAFSA';
r=parseOfferText(estimateDoc,[{id:'e',name:'Example University'}]);
assert.equal(r.fields.annual_cost,53000);assert.equal(r.fields.combined_aid,30000);assert.equal(r.fields.tuition_fees,41000);assert.equal(r.fields.housing_meals,12000);assert.equal(r.fields.student_loans,5500);assert.equal(r.fields.work_study,2000);assert.equal(r.fields.quoted_balance,15500);assert.equal(r.fields.quote_basis,'financed');assert.equal(r.fields.cost_year,'2029–30');assert.equal(r.fields.offer_date,'2026-12-05');assert.equal(r.fields.offer_type,'estimate');
const unofficialDoc='UNOFFICIAL SOFTBALL OFFER ON-CAMPUS\nEstimated Yearly Cost 2026-2027\nTuition $35,000\nHousing & Meals $12,000\nFees $1,000\nTotal Yearly Cost $48, 003\nEstimated Yearly Cost 2026-2027\nAcademic Scholarship (GPA) $20,000\nAthletic Scholarship (Softball) $4,000\nTOTAL SCHOLARSHIP $24,000\nFederal Direct Student Loan (Must complete FAFSA and accept) $5,500\nRemaining Balance Owed for 2026-2027 with FAFSA Loan $18,503\nDISCLAIMER: All numbers subject to change.';
r=parseOfferText(unofficialDoc,[],'e');assert.equal(r.fields.annual_cost,48003);assert.equal(r.fields.tuition_fees,36000);assert.equal(r.fields.housing_meals,12000);assert.equal(r.fields.combined_aid,24000);assert.equal(r.fields.academic_aid,20000);assert.equal(r.fields.athletic_aid,4000);assert.equal(r.fields.student_loans,5500);assert.equal(r.fields.quoted_balance,18503);assert.equal(r.fields.quote_basis,'financed');assert(r.warnings.some(w=>w.includes('reported total is preserved')));
const letter='Example University\nYou have been awarded a scholarship to attend Example University. The total renewable amount of institutional scholarship aid (including academic, athletic, etc.) will be $29,000 starting in the academic school year.\nSupporting Resources:\nAnnual student loans $5,500\nAnnual work-study $2,000\nAnnual scholarships & grants $10,000';
r=parseOfferText(letter,[{id:'e',name:'Example University'}]);assert.equal(r.fields.combined_aid,29000);assert.equal(r.fields.offer_type,'written');assert(!('student_loans' in r.fields));assert(!('work_study' in r.fields));assert(!('annual_cost' in r.fields));
console.log('Three anonymized offer layouts passed: two-column estimate, itemized unofficial offer, narrative award with optional resources.');

r=parseOfferText(estimateDoc+'\nAll Students who are approved and choose to live off campus before reaching 91 credits will have their financial aid reduced by $6,000/year\n', [{id:'e',name:'Example University'}]);assert.equal(r.fields.additional_annual_expenses,800);assert(r.fields.cost_scope.includes('$400 per semester'));assert(r.fields.renewal_terms.includes('$6,000/year'));assert.equal(r.fields.annual_cost,53000);
r=parseOfferText(estimateDoc.replace('Date: 12/5/2026','Date: 12/5/2026\nActual amounts may vary based on FAFSA results, housing, and enrollment status.'),[{id:'e',name:'Example University'}]);assert(r.fields.aid_conditions.includes('FAFSA'));assert(r.fields.aid_conditions.includes('Work-study'));assert.equal(r.fields.additional_annual_expenses,800);
console.log('Additional annual expenses and durable source conditions passed.');

assert(!readableOfferText('f\n£ 2\nH iil\nH H H\nl | 8 gl 5'));
assert(readableOfferText('Example University: you have been awarded a scholarship for the academic year.'));
r=parseOfferText(unofficialDoc.replace('All numbers subject to change.','All numbers are subject to change until official transcripts, test scores, and FAFSA are received and reviewed. This unofficial offer is based on the unofficial transcripts you provided. Tuition and room/board are subject to a 2-3% increase after October board meetings.'),[],'e');
assert(r.fields.aid_conditions.includes('official transcripts'));assert(r.fields.aid_conditions.includes('FAFSA completion'));assert(r.fields.cost_scope.includes('2-3% increase'));assert(r.fields.cost_scope.includes('Reported total preserved'));assert.equal(r.fields.annual_cost,48003);
console.log('OCR text quality gate and durable disclosures passed.');

const emailLetter=letter.replace('Supporting Resources:', 'Fri, Nov 6, 2026, 1110AM\nThe athletic scholarship conditions of the agreement are as follows.\nThe student-athlete shall:\n1. Meet eligibility requirements.\n2. Maintain academic progress.\nWhen you are ready to accept this scholarship offer\nSupporting Resources:\nCampus Visit Grant\nRegister for an official visit.\n$2,000 ($500/year)\nACT /SAT Scores\nSubmit test scores.\n$1,000 ($250/year)\nFederal Pell Grant');
r=parseOfferText(emailLetter,[],'e');
assert.equal(r.fields.offer_date,'2026-11-06');assert.equal(r.fields.combined_aid,29000);assert(r.fields.aid_conditions.includes('$500/year'));assert(r.fields.aid_conditions.includes('$250/year'));assert(r.fields.renewal_terms.includes('\n2.'));assert(!('other_grants' in r.fields));assert(!('student_loans' in r.fields));
assert(!parseOfferText(letter.replace('Supporting Resources:','Fri, Nov 6, 11:10 AM\nSupporting Resources:'),[],'e').fields.offer_date);
console.log('Email date, formatted renewal clauses and unawarded grant opportunities passed.');

// Keep comparison caveats accessible without displacing the offer cards.
const compareGrid=readFileSync(new URL('../components/OfferCompareGrid.tsx',import.meta.url),'utf8');
assert(compareGrid.includes('const [considerationsOpen,setConsiderationsOpen]=useState(false)'));
assert(compareGrid.includes('aria-expanded={considerationsOpen}')&&compareGrid.includes('aria-controls={considerationsId}'));
assert(compareGrid.includes('absolute right-0 top-full')&&compareGrid.includes('warnings.map((w,i)'));
assert(compareGrid.includes("document.addEventListener('pointerdown',dismiss)")&&compareGrid.includes("e.key==='Escape'")&&compareGrid.includes('considerationsButton.current?.focus()'));
assert(!compareGrid.includes('<details open={considerationsOpen}'));
console.log('Offer comparison considerations default to a compact accessible popover.');

// Flat offer accordion: all sections are peers; only the summary is initially open.
assert(compareGrid.includes('function CompareSection(')&&compareGrid.includes('useState(initialOpen)')&&compareGrid.includes('initialOpen=false'));
assert(compareGrid.includes('aria-expanded={open}')&&compareGrid.includes('hidden={!open}'));
assert(compareGrid.includes('<CompareSection title={parentView?"Offer Comparison":"Your Offer Comparison"}')&&compareGrid.includes('<CompareSection title={parentView?"Offer Comparison":"Your Offer Comparison"} initialOpen>'));
assert(compareGrid.includes('<CompareSection title="Annual Cost Breakdown"')&&compareGrid.includes('<CompareSection title="Affordability Calculator"')&&compareGrid.includes('groups.map(g=><CompareSection'));
assert(!compareGrid.includes('<details')&&!compareGrid.includes('>Detailed Comparison</h3>'));
assert(compareGrid.includes('<Affordability chosen={chosen}/>')&&compareGrid.includes('<ComparisonTable chosen={chosen} rows={g.rows}'));
console.log('Flat offer comparison accordion, accessible section controls and preserved financial detail checked.');

assert(compareGrid.includes('flex min-h-12 w-full')&&compareGrid.includes('flex-1 text-left text-sm font-bold')&&!compareGrid.includes('description&&<span'));
assert(compareGrid.includes('About these estimates')&&compareGrid.includes('Blank amounts are unknown, not zero')&&compareGrid.includes('Cost breakdown and affordability'));
assert(compareGrid.includes('(chosen.length>=2||additionalConsiderations.length>0)&&<div ref={considerationsRef}')&&!compareGrid.includes('mt-auto border-t pt-3'));
console.log('Offer comparison headers align consistently; duplicate context moved to the always-accessible considerations control.');

// Summary tells the financial story in order, without changing offer totals.
const summaryCards=compareGrid.slice(compareGrid.indexOf('<CompareSection title={parentView?"Offer Comparison":"Your Offer Comparison"}'),compareGrid.indexOf('<CompareSection title="Annual Cost Breakdown"'));
const summaryLabels=['Annual Gross Cost','Scholarships &amp; Grants','Annual Net Cost','Estimated 4-Year Net Cost','Additional expenses:'];
assert(summaryLabels.every((label,i)=>summaryCards.includes(label)&&(i===0||summaryCards.indexOf(label)>summaryCards.indexOf(summaryLabels[i-1]))));
assert(summaryCards.includes('{money(t.total)}')&&summaryCards.includes('{money(t.aid)}')&&summaryCards.includes("t.aid!==null&&t.aid>0")&&summaryCards.includes('t.coverage!==null')&&summaryCards.includes('Coverage not recorded'));
assert(summaryCards.includes('sm:[grid-template-rows:subgrid]')&&summaryCards.includes('sm:row-span-5')&&summaryCards.includes('t.adjustedNet!==null'));
assert(!summaryCards.includes('Four-year costs assume unchanged costs and aid.')&&compareGrid.includes('Four-year estimates assume unchanged costs and aid.'));
console.log('Offer summary: gross cost, aid, coverage, net costs, aligned rows and retained estimate assumptions checked.');
