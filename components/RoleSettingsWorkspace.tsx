'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {UserRound,Bell,ShieldCheck,Mail,CircleHelp,UsersRound,Building2,ChevronRight,AlertCircle} from 'lucide-react';
import WorkspaceTabs from '@/components/WorkspaceTabs';
import PushNotificationSettings from '@/components/PushNotificationSettings';
import AlertSettings from '@/components/AlertSettings';
import PasswordSettings from '@/components/PasswordSettings';
import GoogleWorkspaceSettings from '@/components/GoogleWorkspaceSettings';
import AccountLifecycleSettings from '@/components/AccountLifecycleSettings';
import SupportCaseForm from '@/components/SupportCaseForm';
import {settingsTabs,type SettingsRole,type SettingsTab} from '@/lib/settings-policy';
const definitions={account:{label:'Account',icon:UserRound},notifications:{label:'Notifications',icon:Bell},access:{label:'Access',icon:ShieldCheck},connections:{label:'Connected Services',icon:Mail},help:{label:'Help',icon:CircleHelp}};
export default function RoleSettingsWorkspace({role,roleLabel,name,email,peoplePending,preview,initialTab}:{role:SettingsRole;roleLabel:string;name:string;email:string;peoplePending:number;preview:boolean;initialTab?:string}){
 const allowed=settingsTabs(role);
 const valid=(v:string|null|undefined):SettingsTab=>allowed.includes(v as SettingsTab)?v as SettingsTab:'account';
 const [tab,setTab]=useState<SettingsTab>(()=>valid(initialTab));
 const [preferencesOpen,setPreferencesOpen]=useState(false);
 useEffect(()=>{const sync=()=>{const hash=window.location.hash.slice(1);const q=new URLSearchParams(window.location.search);setTab(valid(hash==='support'?'help':hash||q.get('tab')||(q.has('google')?'connections':initialTab)))};sync();window.addEventListener('hashchange',sync);window.addEventListener('popstate',sync);return()=>{window.removeEventListener('hashchange',sync);window.removeEventListener('popstate',sync)}},[role,initialTab]);
 function choose(v:SettingsTab){setPreferencesOpen(false);setTab(v);const u=new URL(window.location.href);u.searchParams.set('tab',v);u.hash='';window.history.replaceState(window.history.state,'',u.pathname+u.search)}
 const tabs=allowed.map(value=>({value,...definitions[value],label:value==='access'&&peoplePending?definitions[value].label+' ('+peoplePending+')':definitions[value].label}));
 return <WorkspaceTabs tabs={tabs} value={valid(tab)} onChange={choose} label="Settings sections">
 {preview?<section className="card p-4"><h2 className="font-bold">{definitions[valid(tab)].label}</h2><p className="text-sm text-slate-600 mt-1">Read-only {roleLabel} preview. Personal account details and settings actions are unavailable in preview.</p></section>:<div className="space-y-3">
 {tab==='account'&&<><section className="card p-4 sm:p-5"><h2 className="font-black text-lg">Account Information</h2><dl className="mt-3 grid sm:grid-cols-2 gap-3 text-sm"><div><dt className="text-xs text-slate-500">Name</dt><dd className="font-semibold break-words">{name}</dd></div><div><dt className="text-xs text-slate-500">Current view</dt><dd className="font-semibold">{roleLabel}</dd></div><div className="sm:col-span-2"><dt className="text-xs text-slate-500">Email address</dt><dd className="font-semibold break-all">{email}</dd></div></dl>{role==='athlete'&&peoplePending>0&&<button type="button" onClick={()=>choose('access')} className="mt-3 text-sm font-semibold text-red-700 flex items-center gap-2"><AlertCircle size={16}/>{peoplePending} pending access {peoplePending===1?'request':'requests'} · Review</button>}</section><PasswordSettings compact/><AccountLifecycleSettings role={role}/></>}
 {tab==='notifications'&&<><PushNotificationSettings deviceOnly/><section className="card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-black text-lg">Notification Preferences</h2><p className="text-sm text-slate-600 mt-1">Choose in-app and phone alerts for your role.</p></div><button className="btn" type="button" onClick={()=>setPreferencesOpen(true)}>Manage Preferences</button></section>{preferencesOpen&&<AlertSettings role={role==='super_owner'?'admin':role} platformOnly={role==='super_owner'} onClose={()=>setPreferencesOpen(false)}/>}</>}
 {tab==='access'&&role==='athlete'&&<section className="card p-4 sm:p-5"><h2 className="font-black text-lg">Access & Permissions</h2><p className="text-sm text-slate-600 mt-1">Manage who can access your recruiting information.</p><div className="mt-3 divide-y"><Link href="/manage-access" className="flex items-center gap-3 py-3 hover:text-red-700"><UsersRound size={20}/><div className="flex-1"><div className="font-semibold">Manage People Access {peoplePending>0&&<span className="text-red-700 text-xs">· {peoplePending} pending</span>}</div><p className="text-xs text-slate-500">Parent, guardian and recruiting advisor permissions.</p></div><ChevronRight size={18}/></Link><Link href="/organizations" className="flex items-center gap-3 py-3 hover:text-red-700"><Building2 size={20}/><div className="flex-1"><div className="font-semibold">Organizations</div><p className="text-xs text-slate-500">Join teams, approve access or leave an organization.</p></div><ChevronRight size={18}/></Link></div></section>}
 {tab==='access'&&(role==='advisor'||role==='admin')&&<section className="card p-4 sm:p-5"><h2 className="font-black text-lg">Access & Permissions</h2><div className="mt-2 divide-y"><Link href="/access-requests" className="flex items-center gap-3 py-3 hover:text-red-700"><Building2 size={20}/><div className="flex-1"><div className="font-semibold">Organization Access</div><p className="text-xs text-slate-500">Review your organization and team access requests.</p></div><ChevronRight size={18}/></Link><Link href="/advisors/access" className="flex items-center gap-3 py-3 hover:text-red-700"><UsersRound size={20}/><div className="flex-1"><div className="font-semibold">Player Access</div><p className="text-xs text-slate-500">Review the athletes you are authorized to support.</p></div><ChevronRight size={18}/></Link></div></section>}
 {tab==='connections'&&role==='athlete'&&<GoogleWorkspaceSettings/>}
 {tab==='help'&&<div id="support"><SupportCaseForm role={role}/></div>}
 </div>}
 </WorkspaceTabs>
}
