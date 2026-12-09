export type SettingsRole='athlete'|'parent'|'advisor'|'admin'|'super_owner';
export type SettingsTab='account'|'notifications'|'access'|'connections'|'help';
const roles=['admin','advisor','parent','athlete'] as const;
export function resolveSettingsRole(profileRole:string|undefined,grants:string[],activeView:string|undefined,complete:boolean,hasAthleteProfile:boolean,platform:boolean,platformView:boolean):SettingsRole|null{
 if(platform&&platformView)return 'super_owner';
 const available=new Set(grants.filter(r=>roles.some(x=>x===r)));
 if(profileRole==='parent'&&!hasAthleteProfile)available.delete('athlete');
 if(complete&&activeView&&available.has(activeView))return activeView as SettingsRole;
 if(profileRole&&roles.some(r=>r===profileRole)&&available.has(profileRole))return profileRole as SettingsRole;
 const granted=roles.find(r=>available.has(r));
 if(granted)return granted;
 return grants.length===0&&roles.some(r=>r===profileRole)?profileRole as SettingsRole:platform?'super_owner':null;
}
export function settingsTabs(role:SettingsRole):SettingsTab[]{
 return ['account','notifications',...(role==='athlete'?['access','connections'] as SettingsTab[]:role==='advisor'||role==='admin'?['access'] as SettingsTab[]:[]),'help'];
}
export function settingsRoleLabel(role:SettingsRole,teamAdmin=false){return role==='parent'?'Parent / Guardian':role==='advisor'?'Advisor / Coach':role==='admin'?(teamAdmin?'Team Admin':'Organization Admin'):role==='super_owner'?'Platform Owner':'Athlete'}
export function supportCategories(role:SettingsRole):string[]{
 const common=['account_deletion','bug','ux_feedback','idea','other'];
 return [...(role==='parent'?['missing_athlete','parent_access','missing_import_history']:role==='athlete'?['wrong_organization_access','missing_import_history','google_disconnected','wrong_team','parent_access']:role==='advisor'||role==='admin'?['missing_athlete','wrong_organization_access','missing_import_history','wrong_team','parent_access']:['missing_athlete','wrong_organization_access']),...common];
}
