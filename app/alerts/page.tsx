'use client';
import {useEffect,useState} from 'react';
import AppShell from '@/components/AppShell';
import AlertsCenter from '@/components/AlertsCenter';
import {createClient} from '@/lib/supabase-browser';
import type {AlertRole} from '@/lib/alerts-center';
export default function AlertsPage(){
 const [role,setRole]=useState<AlertRole|null>(null),[error,setError]=useState('');
 useEffect(()=>{let active=true;(async()=>{try{if(new URLSearchParams(window.location.search).has('previewRole'))throw Error('Alerts are unavailable in read-only preview.');const db=createClient();const {data:{user}}=await db.auth.getUser();if(!user)throw Error('Sign in to review alerts.');const [p,r]=await Promise.all([db.from('profiles').select('app_role').eq('id',user.id).single(),db.from('user_roles').select('role').eq('user_id',user.id)]);if(p.error||r.error)throw Error('Could not verify your role.');const allowed=['athlete','parent','advisor','admin'],roles=new Set((r.data||[]).map(x=>x.role));const stored=localStorage.getItem('rr-active-view');const next=stored&&roles.has(stored)?stored:p.data?.app_role;if(!next||!allowed.includes(next))throw Error('Alerts are unavailable for this view.');if(active)setRole(next as AlertRole)}catch(e){if(active)setError(e instanceof Error?e.message:'Could not load alerts.')}})();return()=>{active=false}},[]);
 return <AppShell><main className="mx-auto max-w-4xl px-4 py-6 sm:px-6"><div className="rr-eyebrow">STAY INFORMED</div><h1 className="text-3xl font-black mt-1">Alerts</h1><p className="text-sm text-slate-600 mt-1 mb-5">Review updates and manage notification preferences.</p>{role?<AlertsCenter key={role} role={role} history/>:<p role={error?'alert':'status'} className="text-sm">{error||'Loading alerts…'}</p>}</main></AppShell>
}
