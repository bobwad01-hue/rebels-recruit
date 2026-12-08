'use client';
import {useState,useEffect,type ReactNode} from 'react';
import PageHeader from '@/components/PageHeader';
import WorkspaceTabs from '@/components/WorkspaceTabs';
import {UsersRound,UserPlus,ShieldCheck,Plus} from 'lucide-react';
import SupportInvitations from './SupportInvitations';
import RecruitingRequests from './RecruitingRequests';
type Tab='team'|'requests'|'privacy';
export default function SupportWorkspace({pendingCount,requests,privacy,children}:{pendingCount:number;requests:ReactNode;privacy:ReactNode;children:ReactNode}){
 const [tab,setTab]=useState<Tab>('team'),[inviteOpen,setInviteOpen]=useState(false);
 useEffect(()=>{const sync=()=>setTab(window.location.hash==='#requests'?'requests':window.location.hash==='#privacy'?'privacy':'team');sync();window.addEventListener('hashchange',sync);return()=>window.removeEventListener('hashchange',sync)},[]);
 function select(next:Tab){setTab(next);setInviteOpen(false);window.history.replaceState(window.history.state,'',window.location.pathname+window.location.search+(next==='team'?'':'#'+next))}
 return <><PageHeader eyebrow="YOUR RECRUITING NETWORK" title="Support Team" subtitle="Manage the people who support your recruiting journey." action={<button className="btn btn-red" onClick={()=>{select('requests');setInviteOpen(true)}}><Plus size={17}/>Invite Member</button>}/><WorkspaceTabs<Tab> tabs={[{value:'team',label:'My Support Team',icon:UsersRound},{value:'requests',label:pendingCount?'Requests ('+pendingCount+')':'Requests',icon:UserPlus},{value:'privacy',label:'Access & Privacy',icon:ShieldCheck}]} value={tab} onChange={select} label="Support Team views">{tab==='team'?children:tab==='privacy'?privacy:<div className="space-y-6">{requests}<SupportInvitations open={inviteOpen} onOpen={setInviteOpen}/><RecruitingRequests/></div>}</WorkspaceTabs></>;
}
