// Browser-local, per-account draft records. No Gmail API or new OAuth scopes.
export type EmailDraftContent={
 choice?:{kind:string;label?:string;school?:{name?:string}}|null;
 subject?:string;subjectTouched?:boolean;body?:string;bodyHtml?:string;
 templateId?:string;personalTemplateId?:string|null;opening?:number;
 emailAddress?:string;recipientName?:string;ccCoachIds?:string[];
};
export type EmailDraft=EmailDraftContent & {id:string;updatedAt:string};
const prefix=(userId:string)=>'rltnl:email-drafts:'+userId+':';
export const emailDraftKey=(userId:string,id:string)=>prefix(userId)+id;
export const legacyEmailDraftKey=(userId:string)=>'rltnl:quick-email-draft:'+userId;
export function hasEmailDraftContent(d:EmailDraftContent):boolean{
 return Boolean(d.subjectTouched||String(d.body||'').trim()||String(d.bodyHtml||'').trim()||d.personalTemplateId||(d.templateId&&d.templateId!=='custom'));
}
export function saveEmailDraft(storage:Storage,userId:string,id:string,content:EmailDraftContent){
 if(!hasEmailDraftContent(content)){storage.removeItem(emailDraftKey(userId,id));return}
 storage.setItem(emailDraftKey(userId,id),JSON.stringify({...content,id,updatedAt:new Date().toISOString()}));
}
export function readEmailDraft(storage:Storage,userId:string,id:string):EmailDraft|null{
 const raw=storage.getItem(emailDraftKey(userId,id));if(!raw)return null;
 try{const d=JSON.parse(raw);return d&&d.id===id&&hasEmailDraftContent(d)?d:null}catch{return null}
}
export function listEmailDrafts(storage:Storage,userId:string):EmailDraft[]{
 const keys:string[]=[];for(let i=0;i<storage.length;i++){const k=storage.key(i);if(k&&k.startsWith(prefix(userId)))keys.push(k)}
 return keys.map(k=>readEmailDraft(storage,userId,k.slice(prefix(userId).length))).filter((d):d is EmailDraft=>!!d).sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
}
export function removeEmailDraft(storage:Storage,userId:string,id:string){storage.removeItem(emailDraftKey(userId,id))}
export function migrateLegacyEmailDraft(storage:Storage,userId:string){
 const key=legacyEmailDraftKey(userId),raw=storage.getItem(key);if(!raw)return;
 let d:EmailDraftContent;
 try{d=JSON.parse(raw)}catch{return}
 if(!d||typeof d!=='object')return;
 // An old generated subject and stale recipient are not an unfinished message.
 if(typeof d.subjectTouched!=='boolean')d.subjectTouched=Boolean(String(d.subject||'').trim()&&!String(d.subject||'').startsWith('[Subject]'));
 if(hasEmailDraftContent(d)&&!readEmailDraft(storage,userId,'legacy'))saveEmailDraft(storage,userId,'legacy',d);
 // Remove only after successful migration, so a quota/storage failure cannot lose work.
 storage.removeItem(key);
}
