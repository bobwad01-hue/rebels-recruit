'use client';

import { useState } from 'react';
import Link from 'next/link';
import { requestPasswordReset } from '@/lib/password-recovery-client';
import { PrimaryBrand } from '@/components/BrandLogo';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    setError('');

    const result = await requestPasswordReset(email);
    if (result.error) setError(result.error);
    else setMessage(result.message);
    setBusy(false);
  }

  return (
    <div className="min-h-screen grid place-items-center p-6">
      <form onSubmit={submit} className="card p-8 w-full max-w-md">
        <PrimaryBrand className="text-xl justify-center"/>
        <h1 className="text-2xl font-black mt-8">Forgot your password?</h1>
        <p className="muted mt-1">Enter the email address you use for RLTNL Recruiting and we’ll send you a secure reset link. If you use Google sign-in, manage your Google password with Google.</p>

        <div className="space-y-4 mt-6">
          <input
            className="input"
            type="email"
            placeholder="Email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
          {message && <p role="status" className="text-sm text-green-700">{message}</p>}
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button disabled={busy} className="btn btn-primary w-full">
            {busy ? 'Sending...' : message ? 'Request another reset link' : 'Send reset link'}
          </button>
        </div>

        <p className="text-sm muted mt-6 text-center">
          Remember your password? <Link className="font-bold text-slate-900" href="/login">Sign in</Link>
        </p>
      </form>
    </div>
  );
}

