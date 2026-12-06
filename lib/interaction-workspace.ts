import {addCalendarDays} from '@/lib/recruiting-planning';
export const INTERACTION_GROUPS=[
 {label:'Email',types:['Email Sent','Email Received']},
 {label:'Call',types:['Phone Call','Video Call']},
 {label:'Text',types:['Text']},
 {label:'In Person',types:['College Camp','Campus Visit','Tournament Interaction','Coach Watched Game']},
 {label:'Social Media',types:['X/Twitter DM','Instagram DM','Coach Followed Me','Coach Liked Post','Coach Commented']},
 {label:'Other',types:['Questionnaire','Recruit Me Form Submitted','Coach Contacted Me','Thank You Message','Other']}
];
export const INTERACTION_TYPES=INTERACTION_GROUPS.flatMap(g=>g.types);
export const FOLLOW_DAYS=[1,3,5,7,10,14,30];
export function initiationForType(type:string,previous:string){
 if(['Email Sent','Recruit Me Form Submitted','Questionnaire','Thank You Message'].includes(type))return 'Athlete';
 if(['Email Received','Coach Followed Me','Coach Liked Post','Coach Commented','Coach Contacted Me','Coach Watched Game'].includes(type))return 'Coach';
 return previous;
}
export function followUpDate(date:string,choice:string,custom:string,today:string){if(!choice)return null;if(choice==='custom')return /^\d{4}-\d{2}-\d{2}$/.test(custom)&&custom>=today?custom:null;return FOLLOW_DAYS.includes(Number(choice))?addCalendarDays(today,Number(choice)):null}
export function possibleDuplicateEmail(type:string,rows:{source?:string|null;gmail_message_id?:string|null}[]){return type==='Email Sent'&&rows.some(r=>r.source==='automatic'||!!r.gmail_message_id)}
