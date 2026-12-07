'use client';
import {useEffect} from 'react';
import {useRouter} from 'next/navigation';
import {DATA_CHANGED_EVENT} from '@/lib/feedback';
export default function AthleteHomeRefresh(){
 const router=useRouter();
 useEffect(()=>{let timer:number|undefined;const changed=(event:Event)=>{const detail=(event as CustomEvent).detail;if(!['reminder','reminders','advisor_tasks','interaction','connection','college','coach','event','event_rsvp'].includes(detail?.entity))return;window.clearTimeout(timer);timer=window.setTimeout(()=>router.refresh(),80)};window.addEventListener(DATA_CHANGED_EVENT,changed);return()=>{window.clearTimeout(timer);window.removeEventListener(DATA_CHANGED_EVENT,changed)}},[router]);
 return null;
}
