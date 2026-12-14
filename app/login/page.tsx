'use client';

import { useEffect,useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase-browser';
import { PrimaryBrand } from '@/components/BrandLogo';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [emailMode,setEmailMode]=useState(false);
  const [joinToken,setJoinToken]=useState('');
  useEffect(()=>{const params=new URLSearchParams(window.location.search);setJoinToken(params.get('join_token')||'');if(params.get('error')==='oauth_session')setError('Google sign-in could not be completed. Please try again.');},[]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setResetMessage('');
    const c = createClient();
    const { data: { user }, error } = await c.auth.signInWithPassword({ email, password });
    if (error) setError(/bann?ed|suspend/i.test(error.message)
      ? 'This account is suspended. Contact RLTNL support if you believe this is a mistake.'
      : error.message);
    else if (!user) setError('Unable to sign in. Please try again.');
    else {
      const {data:access,error:statusError}=await c.rpc('current_account_access').maybeSingle();
      if(statusError||!access){location.href='/service-unavailable';return}
      if((access as any).registration_status!=='active'){location.href=joinToken?'/auth/callback?join_token='+encodeURIComponent(joinToken):'/invitation-required';return}
      const [{data:accepted,error:acceptError},{ data: profile,error:profileError },{data:platformRole,error:platformRoleError}] = await Promise.all([
        c.rpc('has_current_legal_acceptance'),
        c.from('profiles').select('app_role,profile_completed_at').eq('id', user.id).single(),
        c.from('platform_roles').select('role').eq('user_id',user.id).eq('role','super_owner').maybeSingle()
      ]);
      if(acceptError||profileError||platformRoleError||!profile){location.href='/service-unavailable';return}
      if(!accepted){location.href='/legal/accept?context=existing_account'+(joinToken?'&join_token='+encodeURIComponent(joinToken):'');return}
      if(joinToken){location.href='/join/'+encodeURIComponent(joinToken);return}
      location.href='/auth/callback';return
    }
    setBusy(false);
  }

  async function forgotPassword() {
    setError('');
    setResetMessage('');
    const cleanEmail = email.trim();
    if (!cleanEmail) { setError('Enter your email address first, then tap Forgot password?'); return; }
    setResetBusy(true);
    const { error } = await createClient().auth.resetPasswordForEmail(cleanEmail, { redirectTo: `${window.location.origin}/auth/callback?next=/reset-password` });
    if (error) setError(error.message);
    else setResetMessage(`Password reset email sent to ${cleanEmail}. Check your inbox and spam folder for a link to create a new password.`);
    setResetBusy(false);
  }

  async function continueWithGoogle() {
    setError('');
    setGoogleBusy(true);
    const { error } = await createClient().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/auth/callback${joinToken?'?join_token='+encodeURIComponent(joinToken):''}` } });
    if (error) { setError(error.message); setGoogleBusy(false); }
  }

  return (
    <div className="min-h-screen grid place-items-center p-4 sm:p-6 bg-slate-50">
      <form onSubmit={submit} className="card p-6 sm:p-8 w-full max-w-md bg-white">
        <PrimaryBrand className="text-xl justify-center"/>
        <h1 className="text-2xl font-black mt-8">Returning Users</h1>
        <p className="muted mt-1">Sign in to your existing RLTNL Recruiting account.</p>
        {joinToken&&<p className="mt-4 text-sm rounded-xl border border-red-100 bg-red-50 p-3 font-semibold">Sign in to add your team's invitation to your existing account.</p>}
        <div className="space-y-4 mt-6">
          <button type="button" disabled={googleBusy} onClick={continueWithGoogle} className="btn btn-red w-full min-h-12 font-black disabled:opacity-40">{googleBusy?'Connecting to Google…':'Sign in with Google'}</button>
          <p className="text-xs text-slate-500 text-center">Already have an account? Use the same Google account you registered with.</p>
          <div className="flex items-center gap-3"><div className="h-px flex-1 bg-slate-200"/><span className="text-xs font-bold text-slate-400">OR</span><div className="h-px flex-1 bg-slate-200"/></div>
          {!emailMode?<button type="button" className="btn w-full min-h-11" onClick={()=>setEmailMode(true)}>Sign in with email and password instead</button>:<div className="space-y-4 rounded-xl border p-4 bg-slate-50">
            <h2 className="font-black text-sm">Sign in with email</h2>
            <input className="input" type="email" autoComplete="email" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} required={emailMode}/>
            <input className="input" type="password" autoComplete="current-password" placeholder="Password" value={password} onChange={e=>setPassword(e.target.value)} required={emailMode}/>
            <div className="text-right -mt-1"><button type="button" onClick={forgotPassword} disabled={resetBusy} className="text-sm font-bold text-red-600 hover:underline disabled:opacity-60">{resetBusy?'Sending reset email…':'Forgot password?'}</button></div>
            {resetMessage&&<div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm font-semibold text-green-800">{resetMessage}</div>}
            <button type="submit" disabled={busy} className="btn w-full min-h-11">{busy?'Signing in…':'Sign In with Email'}</button>
            <button type="button" className="text-xs font-bold text-slate-600 underline w-full" onClick={()=>setEmailMode(false)}>Back to Google sign in</button>
          </div>}
          {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
        </div>
        <section aria-labelledby="new-user-heading" className="mt-7 border-t border-slate-200 pt-6">
          <h2 id="new-user-heading" className="text-lg font-black">New to RLTNL Recruiting?</h2>
          <p className="mt-2 text-sm text-slate-600">Registration is by invitation only. You need a Team Signup Code or an organization invitation to create an account and access recruiting tools.</p>
          <Link className="btn w-full min-h-11 mt-4 text-center justify-center" href={joinToken?'/signup?join_token='+encodeURIComponent(joinToken):'/signup'}>Create Account with Invitation</Link>
          <Link href="/request-access" className="btn w-full min-h-11 mt-2 text-center justify-center">Request Access</Link>
          <p className="mt-3 text-xs text-slate-600">Don't have a code or invitation? Request access and we'll follow up by email. Individual memberships are not yet available.</p>
          <p className="mt-3 text-xs text-slate-600">Interested in bringing RLTNL to your organization? <Link href="/demo" className="font-bold text-red-700 hover:underline">Request a demo</Link>.</p>
        </section>
      </form>
    </div>
  );
}
