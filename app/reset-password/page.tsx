'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PrimaryBrand } from '@/components/BrandLogo';

const INVALID = 'This password reset link is invalid, expired, or has already been used. Request a new link and open it in the same browser where you requested it.';

export default function ResetPassword() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<'checking' | 'ready' | 'invalid' | 'done'>('checking');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (new URLSearchParams(window.location.search).has('error')) {
      setState('invalid'); setError(INVALID); return;
    }
    fetch('/auth/recovery', { cache: 'no-store' }).then(async res => {
      const data = await res.json();
      if (!active) return;
      if (res.ok && data.ready) setState('ready');
      else { setState('invalid'); setError(data.error || INVALID); }
    }).catch(() => {
      if (active) { setState('invalid'); setError('Unable to verify your reset link. Try requesting a new one.'); }
    });
    return () => { active = false; };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (state !== 'ready' || busy) return;
    setError('');
    if (password.length < 8) { setError('Your new password must be at least 8 characters.'); return; }
    if (password !== confirm) { setError('The passwords do not match.'); return; }
    setBusy(true);
    try {
      const res = await fetch('/auth/recovery', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({ action: 'update', password, confirm }),
      });
      const data = await res.json();
      if (res.ok && data.updated) {
        setPassword(''); setConfirm(''); setState('done');
        setMessage(data.sessionWarning
          ? 'Your password was updated. Sign in again with your new password. We could not confirm that every other device was signed out.'
          : 'Your password has been updated. Sign in with your new password to return to your existing account.');
      } else {
        setError(data.error || 'Unable to update your password. Please try again.');
        if (data.expired || res.status === 401) { setPassword(''); setConfirm(''); setState('invalid'); }
      }
    } catch { setError('Unable to update your password. Please try again.'); }
    finally { setBusy(false); }
  }

  return (
    <div className="min-h-screen grid place-items-center p-4 sm:p-6 bg-slate-50">
      <form onSubmit={submit} className="card p-6 sm:p-8 w-full max-w-md bg-white">
        <PrimaryBrand className="text-xl justify-center"/>
        <h1 className="text-2xl font-black mt-8">Set a new password</h1>
        {state === 'checking' && <p role="status" className="muted mt-4">Verifying your reset link…</p>}
        {state === 'ready' && (
          <div className="space-y-4 mt-6">
            <p className="muted">Choose a new password for your RLTNL Recruiting account.</p>
            <label className="block text-sm font-semibold">New password
              <input className="input mt-1" type="password" value={password} onChange={e => setPassword(e.target.value)}
                required minLength={8} maxLength={128} autoComplete="new-password" />
            </label>
            <label className="block text-sm font-semibold">Confirm new password
              <input className="input mt-1" type="password" value={confirm} onChange={e => setConfirm(e.target.value)}
                required minLength={8} maxLength={128} autoComplete="new-password" />
            </label>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <button disabled={busy} className="btn btn-red w-full min-h-12 font-black disabled:opacity-40">
              {busy ? 'Updating…' : 'Update password'}
            </button>
          </div>
        )}
        {state === 'invalid' && (
          <div className="space-y-4 mt-6">
            <p role="alert" className="text-sm text-red-600">{error}</p>
            <Link href="/forgot-password" className="btn btn-red w-full text-center justify-center">Request a new reset link</Link>
            <Link href="/login" className="btn w-full text-center justify-center">Back to sign in</Link>
          </div>
        )}
        {state === 'done' && (
          <div className="space-y-4 mt-6">
            <p role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm font-semibold text-green-800">{message}</p>
            <a href="/login" className="btn btn-red w-full text-center justify-center">Sign in</a>
          </div>
        )}
      </form>
    </div>
  );
}
