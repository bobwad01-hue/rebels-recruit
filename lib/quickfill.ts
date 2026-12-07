export const DETAIL_FIELDS=[
 {key:'first_name',label:'First name',group:'Personal',kind:'text',max:100},
 {key:'middle_name',label:'Middle name',group:'Personal',kind:'text',max:100},
 {key:'last_name',label:'Last name',group:'Personal',kind:'text',max:100},
 {key:'weighted_gpa',label:'Weighted GPA',group:'Academics',kind:'number',min:0,max:10,step:'any'},
 {key:'unweighted_gpa',label:'Unweighted GPA',group:'Academics',kind:'number',min:0,max:4,step:'any'},
 {key:'act_score',label:'ACT composite score',group:'Academics',kind:'number',min:1,max:36,step:1},
 {key:'sat_score',label:'SAT total score',group:'Academics',kind:'number',min:400,max:1600,step:1},
 {key:'height_feet',label:'Height (feet)',group:'Athletic',kind:'number',min:3,max:8,step:1},
 {key:'height_inches',label:'Height (additional inches)',group:'Athletic',kind:'number',min:0,max:11,step:1},
 {key:'weight_lb',label:'Weight (lb)',group:'Athletic',kind:'number',min:40,max:600,step:1},
 {key:'naia_id',label:'NAIA Eligibility Center ID',group:'Links & eligibility',kind:'text',max:100},
 {key:'highlight_url',label:'Highlight video URL',group:'Links & eligibility',kind:'url',max:2048},
 {key:'additional_profile_url',label:'Additional recruiting profile URL',group:'Links & eligibility',kind:'url',max:2048}
] as const;
export type DetailKey=typeof DETAIL_FIELDS[number]['key'];
export type Details=Record<DetailKey,string>;
export const clean=(v:unknown)=>v===null||v===undefined?'':String(v).trim();
// Use the profile's public name as the source of truth. Only reuse saved boundaries
// if they actually match that name; never promote unrelated private answers.
export function profileNameParts(fullName:unknown,detail?:Partial<Details>|null){
 const full=clean(fullName),normalize=(v:unknown)=>clean(v).replace(/\s+/g,' ');
 const first=clean(detail?.first_name),last=clean(detail?.last_name),middle=clean(detail?.middle_name);
 if(first&&last&&([first,last].join(' ')===normalize(full)||[first,middle,last].filter(Boolean).join(' ')===normalize(full)))return {first,last};
 const [head='',...tail]=full.split(/\s+/);
 return {first:head,last:tail.join(' ')};
}
export function profileDisplayName(first:string,last:string,original:string,originalParts:{first:string;last:string}){
 return first.trim()===originalParts.first&&last.trim()===originalParts.last&&original.trim()?original.trim():[first.trim(),last.trim()].filter(Boolean).join(' ');
}
export function detailsFrom(row:any):Details{return Object.fromEntries(DETAIL_FIELDS.map(f=>[f.key,clean(row?.[f.key])])) as Details}
export function safeWebsite(value:unknown){try{const url=new URL(clean(value));return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password?url.href:''}catch{return ''}}
export function detailPayload(details:Details){const result:Record<string,string|number|null>={};for(const field of DETAIL_FIELDS){const value=clean(details[field.key]);if(!value){result[field.key]=null;continue}if(field.kind==='number'){const n=Number(value);if(!Number.isFinite(n)||n<field.min||n>field.max||(field.step===1&&!Number.isInteger(n)))throw Error('Enter a valid '+field.label+'.');result[field.key]=n}else{if(value.length>field.max||field.kind==='url'&&(!safeWebsite(value)||!value.startsWith('https://')))throw Error('Enter a valid '+field.label+' (HTTPS for links).');result[field.key]=value}}if((result.height_feet===null)!==(result.height_inches===null))throw Error('Enter both feet and additional inches for height, or leave both blank.');return result}
export const QUESTIONNAIRE_TYPES=['Recruit Me Form Submitted','Questionnaire','Imported Recruit Me Form Submitted','Imported Questionnaire'];
export function handedness(value:unknown){const m=clean(value).match(/^([RL])\/([RL])(?:\s*\(Slap\))?$/i);return m?{throws:m[1].toUpperCase()==='R'?'Right':'Left',bats:m[2].toUpperCase()==='R'?'Right':'Left',style:/slap/i.test(clean(value))?'Slapper':''}:{throws:'',bats:'',style:''}}
export type QuickField={label:string;value:string;aliases?:string};
export type QuickGroup={title:string;fields:QuickField[]};
export function quickFillGroups(profile:any,athlete:any,sig:any,team:any,detail:any,email:string):QuickGroup[]{
 const positions=Array.isArray(athlete.positions)?athlete.positions:[],majors=Array.isArray(athlete.interested_majors)?athlete.interested_majors.join(', '):'',hand=handedness(sig.throwBat);
 const teamRow=(team.teams||[]).find((x:any)=>x.id===team.currentTeamId),orgRow=(team.organizations||[]).find((x:any)=>x.organization_id===team.currentOrganizationId),org=Array.isArray(orgRow?.organizations)?orgRow.organizations[0]:orgRow?.organizations;
 const nameParts=profileNameParts(profile.full_name,detail);
 const group=(title:string,fields:[string,unknown,string?][])=>({title,fields:fields.map(([label,value,aliases])=>({label,value:clean(value),aliases}))});
 return [
 group('Personal Information',[['Full name',profile.full_name],['First name',nameParts.first],['Last name',nameParts.last],['Email',email||profile.email],['Phone',profile.phone,'cell mobile'],['Home city',athlete.home_city,'hometown'],['Home state',athlete.primary_state],['ZIP code',athlete.home_zip,'postal'],['Graduation year',athlete.class_year,'class year']]),
 group('Athletic Information',[['Primary position',positions[0]],['Secondary positions',positions.slice(1).join(', ')],['All positions',positions.join(', ')],['Jersey number',athlete.jersey_number],['Throws',hand.throws,'throwing hand'],['Bats',hand.bats,'batting hand'],['Throws / Bats',sig.throwBat],['Hitting style',hand.style,'slap hitter'],['Height (feet)',detail.height_feet],['Height (additional inches)',detail.height_inches],['Weight (lb)',detail.weight_lb]]),
 group('Academic Information',[['Profile GPA (scale not specified)',athlete.gpa],['Weighted GPA',detail.weighted_gpa],['Unweighted GPA',detail.unweighted_gpa],['ACT composite score',detail.act_score],['SAT total score',detail.sat_score],['Academic interests / intended majors',majors]]),
 group('Travel / Club Team',[['Travel organization',org?.name||orgRow?.name],['Travel team',teamRow?.name],['Travel coach',sig.travelTeamCoachName],['Travel coach email',sig.travelTeamCoachEmail],['Travel coach phone',sig.travelTeamCoachPhone]]),
 group('High School',[['High school',athlete.school_name],['High school city',sig.highSchoolCity],['High school state',sig.highSchoolState],['High school coach',sig.highSchoolCoachName],['High school coach email',sig.highSchoolCoachEmail],['High school coach phone',sig.highSchoolCoachPhone]]),
 group('Recruiting Links & Eligibility',[['X / Twitter',sig.xTwitter],['SportsRecruits profile',sig.sportsRecruitsUrl],['Highlight video',detail.highlight_url],['Additional recruiting profile',detail.additional_profile_url],['NCAA Eligibility Center number',sig.ncaaNumber,'ncaa id'],['NAIA Eligibility Center ID',detail.naia_id]])
 ];
}
export function filterQuickFill(groups:QuickGroup[],query:string,missing:boolean){const terms=query.toLowerCase().trim().split(/\s+/).filter(Boolean);return groups.map(g=>({...g,fields:g.fields.filter(f=>(!missing||!f.value)&&terms.every(t=>(g.title+' '+f.label+' '+f.value+' '+(f.aliases||'')).toLowerCase().includes(t)))})).filter(g=>g.fields.length)}
