export type FitFactorKey='division'|'school_type'|'distance'|'climate'|'academics'|'school_size'|'campus_setting'|'cost';
export type FitFactor={key:FitFactorKey;label:string;matched:boolean;detail:string;weight:number};
export type FitResult={percent:number|null;matched:number;evaluated:number;requested:number;coverage:number;factors:FitFactor[];unavailable:string[];reasons:string[];pending:boolean};
export type CollegeFitSchool={id:string;division?:string|null;school_type?:string|null;enrichment?:{climate_profile?:string[]|null;undergraduate_enrollment?:number|null;campus_setting?:string|null;locale_code?:number|null;total_cost_in_state?:number|null;total_cost_out_of_state?:number|null;source_year?:number|null}|null};
export type CollegeFitDrive={minutes:number};
export type CollegeFitPrograms={known:Set<string>;matches:Record<string,string[]>;pending:boolean};
const norm=(v:unknown)=>String(v??'').toLowerCase().trim();
const compact=(v:unknown)=>norm(v).replace(/[^a-z0-9]/g,'');
const chosen=(v:unknown):string[]=>Array.isArray(v)?v.filter(x=>typeof x==='string'&&x.trim()&&x!=='No preference'&&x!=='Either works'):[];
export function divisionLabel(v:unknown){const s=compact(v);if(s.includes('division1')||s.includes('d1')||s==='ncaadi')return'D1';if(s.includes('division2')||s.includes('d2')||s==='ncaadii')return'D2';if(s.includes('division3')||s.includes('d3')||s==='ncaadiii')return'D3';if(s.includes('naia'))return'NAIA';if(s.includes('juco')||s.includes('njcaa')||s.includes('juniorcollege')||s==='jc')return'JUCO';return String(v||'');}
function divisionChoice(v:unknown){return divisionLabel(v)}
export function academicSearchTerms(interests:unknown):string[]{
  const parts=chosen(interests).flatMap(x=>x.split(/\s*[,;]\s*|\s+\/\s+/)).map(x=>x.trim()).filter(Boolean);
  const aliases:Record<string,string[]>={
    'child psychology':['child psychology','psychology'],
    'pre-med':['pre-medicine','biological sciences'], 'pre med':['pre-medicine','biological sciences'],
    'business':['business','commerce'], 'education':['education','teaching'],
    'exercise science':['exercise science','kinesiology'],'kinesiology':['kinesiology','exercise science'],
    'sports management':['sport management','sport and fitness administration'],
    'nursing':['nursing','registered nurse'],
    'criminal justice':['criminal justice'],
    'film':['film','cinema'],
    'dental hygiene':['dental hygiene'],
    'psychology':['psychology'],
    'computer science':['computer science'],
    'architectural engineering':['architectural engineering'],
  };
  const terms=parts.flatMap(x=>aliases[norm(x)]||[norm(x)]);
  return [...new Set(terms.filter(x=>x.length>=3&&x.length<=90))].slice(0,20);
}
export function schoolSize(enrollment:unknown){return typeof enrollment==='number'&&Number.isFinite(enrollment)&&enrollment>=0?(enrollment<2500?'Small':enrollment<10000?'Medium':'Large'):null;}
export function publishedCostYear(year:unknown){return typeof year==='number'&&Number.isInteger(year)&&year>=1900&&year<2100?`${year}–${String(year+1).slice(-2)}`:null;}
const money=(n:number)=>String.fromCharCode(36)+n.toLocaleString('en-US');
const campusLabel=(v:unknown)=>{const s=norm(v);return s==='town'||s==='college town'?'Town':s==='urban'||s==='city'?'Urban':s==='suburban'?'Suburban':s==='rural'?'Rural':null;};
function hasMeaningful(v:unknown){return chosen(v).length>0}
export function evaluateCollegeFit(s:CollegeFitSchool,fit:any,drive:CollegeFitDrive|undefined,programs:CollegeFitPrograms):FitResult|null{
  if(!fit)return null;
  const factors:FitFactor[]=[],unavailable:string[]=[];
  let requested=0;
  const priorities=chosen(fit.top_priorities);
  const weight=(key:FitFactorKey)=>{
    const priority:Record<FitFactorKey,string>={division:'Softball level',school_type:'School type',distance:'Distance from home',climate:'Weather',academics:'Academics',school_size:'School size',campus_setting:'Campus setting',cost:'Cost'};
    let w=priorities.includes(priority[key])?2:1;
    if(key==='distance'&&fit.distance_importance==='Must-have')w=Math.max(w,3);
    if(key==='distance'&&fit.distance_importance==='Strong preference')w=Math.max(w,2);
    if(key==='cost'&&['Must-have','Strong factor','Strong preference'].includes(fit.cost_importance))w=Math.max(w,2);
    return w;
  };
  function check(key:FitFactorKey,label:string,active:boolean,available:boolean,matched:boolean,detail:string){
    if(!active)return;
    requested++;
    if(!available){unavailable.push(label);return}
    factors.push({key,label,matched,detail,weight:weight(key)});
  }
  const levels=chosen(fit.divisions);
  const schoolLevel=divisionLabel(s.division);
  check('division','Softball level',levels.length>0,['D1','D2','D3','NAIA','JUCO'].includes(schoolLevel),levels.some(x=>divisionChoice(x)===schoolLevel),schoolLevel?(levels.some(x=>divisionChoice(x)===schoolLevel)?'Matches: ':'Outside selected levels: ')+schoolLevel:'');
  const types=chosen(fit.school_types);
  check('school_type','School type',types.length>0,!!s.school_type,types.some(x=>norm(s.school_type)===norm(x)),s.school_type?(types.some(x=>norm(s.school_type)===norm(x))?'Matches: ':'Outside selected types: ')+s.school_type:'');
  const max=Number(fit.max_drive_minutes||0),distanceActive=max>0&&max<99999&&fit.distance_importance!=='Doesn’t matter';
  const within=!!drive&&drive.minutes<=max;
  check('distance','Distance from home',distanceActive,!!drive&&Number.isFinite(drive.minutes),within,drive?(within?'Within':'Beyond')+' preferred '+Math.round(max/60)+'-hour drive range':'');
  const weather=chosen(fit.weather_preferences).filter(x=>x!=='Snow is okay');
  const climate=(s.enrichment?.climate_profile||[]).filter(Boolean);
  const weatherMatch=weather.some(x=>climate.some(c=>norm(c)===norm(x)));
  check('climate','Climate',weather.length>0,climate.length>0,weatherMatch,climate.length?(weatherMatch?'Matches: ':'Outside preferred climate: ')+climate.join(', '):'');
  const majors=academicSearchTerms(fit.academic_interests);
  const matches=programs.matches[s.id]||[];
  check('academics','Academic interests',majors.length>0,!programs.pending&&programs.known.has(s.id),matches.length>0,matches.length?'Related programs with reported completions: '+matches.slice(0,2).join(', '):'No related program found in reported completions (not proof a major is unavailable)');
  const size=schoolSize(s.enrichment?.undergraduate_enrollment);
  const sizes=chosen(fit.school_sizes);
  const sizeMatch=sizes.some(x=>norm(x)===norm(size));
  check('school_size','School size',sizes.length>0,size!==null,sizeMatch,size?size+' · '+s.enrichment!.undergraduate_enrollment!.toLocaleString('en-US')+' undergraduates':'');
  const setting=campusLabel(s.enrichment?.campus_setting);
  const settings=chosen(fit.settings);
  check('campus_setting','Campus setting',settings.length>0,setting!==null,settings.some(x=>campusLabel(x)===setting),setting?setting+(setting==='Town'?' (federal town classification; campus character may vary)':''):'');
  const budget=Number(fit.max_annual_cost);
  const costActive=(Number.isFinite(budget)&&budget>0)||fit.cost_importance==='Must-have'||fit.cost_importance==='Strong factor'||priorities.includes('Cost');
  const costYear=publishedCostYear(s.enrichment?.source_year);
  const inCost=s.enrichment?.total_cost_in_state;
  const outCost=s.enrichment?.total_cost_out_of_state;
  const valid=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>0;
  const costKnown=!!costYear&&valid(inCost)&&valid(outCost)&&Number.isFinite(budget)&&budget>0;
  const low=costKnown?Math.min(inCost!,outCost!):0,high=costKnown?Math.max(inCost!,outCost!):0;
  // Residency is not established by a home ZIP. Only score when both reported prices agree against the budget.
  const costComparable=costKnown&&(high<=budget||low>budget);
  const costDetail=costKnown?(low===high?money(low):money(low)+'–'+money(high))+' published annual cost ('+costYear+', before aid) · '+(high<=budget?'Within':low>budget?'Above':'Depends on residency')+' '+money(budget)+' budget; actual cost may differ':'';
  check('cost','Cost / affordability',costActive,costComparable,high<=budget,costDetail);
  const unverified:[unknown,string][]=[
    [fit.campus_experience,'Campus experience'],
    [fit.city_access_preferences,'City access'],
    [chosen(fit.religious_affiliation_preferences).filter(x=>x!=='Open to religious affiliation'),'Religious affiliation'],
    [fit.competition_preferences,'Playing opportunity / program culture'],
  ];
  for(const [value,label] of unverified){if(hasMeaningful(value)){requested++;unavailable.push(label)}}
  if(fit.athletic_aid_required==='No'||fit.athletic_aid_required==='Maybe, depending on other aid'){requested++;unavailable.push('Financial aid')}
  const evaluated=factors.length,matched=factors.filter(x=>x.matched).length;
  const weightTotal=factors.reduce((n,x)=>n+x.weight,0);
  const percent=weightTotal?Math.round(factors.reduce((n,x)=>n+(x.matched?x.weight:0),0)/weightTotal*100):null;
  return{percent,matched,evaluated,requested,coverage:requested?evaluated/requested:0,factors,unavailable,reasons:factors.filter(x=>x.matched).map(x=>x.detail),pending:programs.pending&&majors.length>0};
}
export function factorFor(result:FitResult|null|undefined,key:FitFactorKey){return result?.factors.find(f=>f.key===key)}
export function fitTooltip(result:FitResult|null|undefined){if(!result||result.percent==null)return 'Not enough verified information to calculate a match';return result.percent+'% Match across '+result.evaluated+' checked factor'+(result.evaluated===1?'':'s')+'. '+(result.unavailable.length?'Not yet evaluated: '+result.unavailable.join(', ')+'. ':'')+'This does not measure a coach’s recruiting interest.'}

export function fitPresentation(result:FitResult|null|undefined){
 if(!result)return {label:'Fit not set',tone:'text-slate-500',score:null};
 if(result.pending)return {label:'Checking fit…',tone:'text-slate-500',score:null};
 if(result.percent==null||result.evaluated<2||result.coverage<0.5)return {label:'Limited Data',tone:'text-slate-600',score:null};
 const label=result.percent>=90?'Strong Match':result.percent>=75?'Good Match':result.percent>=50?'Moderate Match':'Low Match';
 const tone=result.percent>=90?'text-green-900':result.percent>=75?'text-emerald-700':result.percent>=50?'text-amber-700':'text-slate-600';
 return {label,tone,score:result.percent};
}
// Only the highest match tier receives a green fill. Keep the background
// confined to its label rather than highlighting the entire card or row.
export function fitLabelClass(result:FitResult|null|undefined,pill=false){
 const presentation=fitPresentation(result);
 if(presentation.label==='Strong Match')return presentation.tone+(pill?' bg-green-100 border-green-200':' inline-block rounded-md bg-green-100 px-1.5 py-0.5');
 return presentation.tone+(pill?' bg-slate-50 border-slate-200':'');
}
export function fitRank(result:FitResult|null|undefined){if(!result||result.pending||result.percent==null)return -1;const requiredMismatch=result.factors.some(f=>!f.matched&&f.weight>=3);return result.percent*result.coverage-(requiredMismatch?100:0);}
// Recommendation order matches the visible fit label first; coverage-weighted
// fit, priority mismatches and evidence break ties within that label.
export function compareRecommendationFit(a:FitResult|null|undefined,b:FitResult|null|undefined){
 const tier=(result:FitResult|null|undefined)=>{
  const score=fitPresentation(result).score;
  return score==null?0:score>=90?4:score>=75?3:score>=50?2:1;
 };
 return tier(b)-tier(a)||fitRank(b)-fitRank(a)||(b?.percent??-1)-(a?.percent??-1)||(b?.evaluated??0)-(a?.evaluated??0)||(b?.matched??0)-(a?.matched??0);
}
export function displayDivision(value:unknown){const d=divisionLabel(value);return ({D1:'NCAA DI',D2:'NCAA DII',D3:'NCAA DIII'} as Record<string,string>)[d]||d||'Not available';}

const factorPriority:Record<FitFactorKey,string[]>={academics:['Academics'],cost:['Cost'],campus_setting:['Campus setting','Campus life'],school_size:['School size','Campus life'],distance:['Distance from home'],division:['Softball level'],climate:['Weather'],school_type:['School type']};
export function orderedFitFactors(result:FitResult|null|undefined,priorities:unknown=[]){
 const selected=chosen(priorities);
 const rank=(key:FitFactorKey)=>{const n=selected.findIndex(x=>factorPriority[key].includes(x));return n<0?99:n};
 const fallback:FitFactorKey[]=['academics','cost','campus_setting','school_size','distance','division','climate','school_type'];
 return [...(result?.factors||[])].sort((a,b)=>rank(a.key)-rank(b.key)||b.weight-a.weight||fallback.indexOf(a.key)-fallback.indexOf(b.key));
}
export function fitMatchSummary(result:FitResult){
 if(fitPresentation(result).score===null)return null;
 if(result.evaluated>0&&result.matched===result.evaluated)return 'Matches all '+result.evaluated+' evaluated preferences.';
 return result.percent+'% weighted match across evaluated preferences.';
}
function shortAcademicReason(detail:string){
 const titles=detail.replace('Related programs with reported completions: ','');
 if(titles.split(', ').every(t=>/criminal justice/i.test(t)))return 'Related programs in Criminal Justice';
 if(/^[^,]{1,65}$/.test(titles))return 'Related programs in '+titles;
 return 'Related academic programs found';
}
export function fitCardReasons(result:FitResult|null|undefined,priorities:unknown=[]){
 if(!result||result.pending)return [];
 return orderedFitFactors(result,priorities).filter(f=>f.matched).slice(0,3).map(f=>{
  switch(f.key){
   case 'division':return 'Matches your preferred softball level';
   case 'academics':return shortAcademicReason(f.detail);
   case 'cost':return 'Within your budget (historical published cost before aid)';
   case 'school_size':return 'Matches your preferred school size';
   case 'campus_setting':return 'Matches your campus preferences';
   case 'distance':return 'Within your preferred distance';
   case 'climate':return 'Matches your climate preference';
   case 'school_type':return 'Matches your preferred school type';
   default:return f.detail;
  }
 });
}
export function publishedCostFilter(s:CollegeFitSchool,budget:number):'within'|'above'|'unknown'{
 const e=s.enrichment,a=e?.total_cost_in_state,b=e?.total_cost_out_of_state;
 if(!publishedCostYear(e?.source_year)||typeof a!=='number'||typeof b!=='number'||!Number.isFinite(a)||!Number.isFinite(b)||a<=0||b<=0)return 'unknown';
 return Math.max(a,b)<=budget?'within':Math.min(a,b)>budget?'above':'unknown';
}
export function matchesEnrichmentFilters(s:CollegeFitSchool,filters:{size:string;setting:string;type:string;cost:string}){
 return (filters.size==='All'||schoolSize(s.enrichment?.undergraduate_enrollment)===filters.size)
 &&(filters.setting==='All'||campusLabel(s.enrichment?.campus_setting)===filters.setting)
 &&(filters.type==='All'||norm(s.school_type)===norm(filters.type))
 &&(filters.cost==='All'||publishedCostFilter(s,Number(filters.cost))!=='above');
}
