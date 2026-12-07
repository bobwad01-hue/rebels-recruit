'use client';
import Link from 'next/link';
import {useEffect} from 'react';
import {UserRound,SlidersHorizontal,ClipboardList} from 'lucide-react';
import PageHeader from '@/components/PageHeader';

export type ProfileTab='profile'|'fit'|'quickfill';
const tabs=[{id:'profile',href:'/profile',label:'Athlete Profile',Icon:UserRound},{id:'fit',href:'/fit-profile',label:'School Fit',Icon:SlidersHorizontal},{id:'quickfill',href:'/recruiting-quickfill',label:'Recruiting QuickFill',Icon:ClipboardList}] as const;

// Route-backed tabs deliberately keep existing URLs, bookmarks, onboarding and companion mode intact.
export default function ProfileWorkspaceHeader({active,dirty=false,saving=false,action}:{active:ProfileTab;dirty?:boolean;saving?:boolean;action?:React.ReactNode}){
 useEffect(()=>{if(!dirty&&!saving)return;const unload=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=""};const guard=(e:MouseEvent)=>{const target=e.target instanceof Element?e.target.closest("a[href]"):null;if(!target||target.closest("[data-profile-tabs]")||target.getAttribute("target")==="_blank"||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;const url=new URL((target as HTMLAnchorElement).href,location.href);if(url.pathname===location.pathname&&url.search===location.search)return;if(saving||!window.confirm("You have unsaved changes. Leave without saving?")){e.preventDefault();e.stopPropagation()}};window.addEventListener("beforeunload",unload);document.addEventListener("click",guard,true);return()=>{window.removeEventListener("beforeunload",unload);document.removeEventListener("click",guard,true)}},[dirty,saving]);
 return <><PageHeader title="My Profile" subtitle="Manage your athlete information, school preferences and recruiting questionnaire details." action={action}/>
 <nav data-profile-tabs aria-label="My Profile sections" className="sticky top-0 z-30 bg-[#f4f5f8] mb-5 flex gap-5 sm:gap-7 overflow-x-auto border-b border-slate-200">
 {tabs.map(({id,href,label,Icon})=><Link key={id} href={href} aria-current={active===id?'page':undefined} onClick={event=>{if(active===id){event.preventDefault();return}if(saving||(dirty&&!window.confirm('You have unsaved changes. Leave this tab without saving?')))event.preventDefault()}} className={'shrink-0 flex items-center gap-2 border-b-2 px-1 py-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-red-600 '+(active===id?'border-red-600 text-red-700':'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300')}><Icon size={17} aria-hidden="true"/>{label}</Link>)}
 </nav></>;
}
