'use client';
import {useState,type FormEvent} from 'react';
import Link from 'next/link';
import {PrimaryBrand} from '@/components/BrandLogo';

export default function RequestAccess(){
 const [form,setForm]=useState({fullName:'',email:'',roleTitle:'',organizationName:'',message:'',website:'',privacyAccepted:false,ageConfirmed:false});
 const [busy,setBusy]=useState(false),[done,setDone]=useState(false),[error,setError]=useState('');
 const change=(key:keyof typeof form,value:string|boolean)=>setForm(current=>({...current,[key]:value}));
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy)return;setBusy(true);setError('');
  try{
   const response=await fetch('/api/demo-request',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...form,inquiryType:'access',preferredContact:'email'})});
   const result=await response.json();if(!response.ok)throw Error(result.error||'Could not submit your request.');
   setDone(true);
  }catch(cause){setError(cause instanceof Error?cause.message:'Could not submit your request.');}finally{setBusy(false)}
 }
 return <main className="min-h-screen bg-slate-50 px-4 py-10 sm:py-16">
 <section className="card mx-auto max-w-lg bg-white p-6 sm:p-8">
 <div className="flex justify-center"><PrimaryBrand className="text-xl justify-center"/></div>
 {done?<div role="status" className="mt-8">
  <h1 className="text-2xl font-black">Access request received</h1>
  <p className="mt-3 text-sm leading-6 text-slate-600">Thank you for your interest in RLTNL Recruiting. We'll follow up at the email address you provided. Your request does not create an account or grant access.</p>
  <Link href="/" className="btn mt-6 w-full justify-center">Return to Home</Link>
 </div>:<>
 <h1 className="mt-8 text-2xl font-black">Request Access</h1>
 <p className="mt-2 text-sm leading-6 text-slate-600">RLTNL Recruiting is currently available by invitation only. Tell us a little about yourself and we'll follow up by email. Individual memberships are not open yet.</p>
 <form onSubmit={submit} className="mt-6 space-y-4">
 <label className="block text-sm font-bold">Full name<input className="input mt-1 w-full" autoComplete="name" required minLength={2} maxLength={100} value={form.fullName} onChange={e=>change('fullName',e.target.value)}/></label>
 <label className="block text-sm font-bold">Email address<input className="input mt-1 w-full" type="email" autoComplete="email" required maxLength={254} value={form.email} onChange={e=>change('email',e.target.value)}/></label>
 <label className="block text-sm font-bold">How would you use RLTNL Recruiting?<select className="input mt-1 w-full" required value={form.roleTitle} onChange={e=>change('roleTitle',e.target.value)}><option value="">Select your role</option>{['Athlete','Parent / Guardian','Advisor / Coach','Organization Admin','Other'].map(role=><option key={role} value={role}>{role}</option>)}</select></label>
 <label className="block text-sm font-bold">Organization or team <span className="font-normal text-slate-500">(optional)</span><input className="input mt-1 w-full" maxLength={150} value={form.organizationName} onChange={e=>change('organizationName',e.target.value)}/></label>
 <label className="block text-sm font-bold">Anything else you'd like us to know? <span className="font-normal text-slate-500">(optional)</span><textarea className="input mt-1 w-full min-h-24" maxLength={2000} value={form.message} onChange={e=>change('message',e.target.value)}/></label>
 <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={e=>change('website',e.target.value)}/></label></div>
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" required checked={form.ageConfirmed} onChange={e=>change('ageConfirmed',e.target.checked)}/><span>I confirm that I am age 13 or older.</span></label>
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" required checked={form.privacyAccepted} onChange={e=>change('privacyAccepted',e.target.checked)}/><span>I understand RLTNL will use this information to respond to my inquiry, as described in the <Link href="/privacy" target="_blank" className="font-bold text-red-700 underline">Privacy Policy</Link>.</span></label>
 {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
 <button type="submit" disabled={busy} className="btn btn-red w-full min-h-12 justify-center">{busy?'Submitting…':'Submit Access Request'}</button>
 <p className="text-xs text-center text-slate-500">No account or signup code is needed to submit an inquiry.</p>
 </form>
 <div className="mt-5 border-t pt-4 text-center text-sm"><Link href="/signup" className="font-bold">Have a code or invitation? Create your account</Link><p className="mt-3"><Link href="/login" className="font-bold text-red-700">Back to Sign In</Link></p></div>
 </>}
 </section></main>;
}
