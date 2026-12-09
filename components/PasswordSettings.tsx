'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase-browser';

export default function PasswordSettings({compact=false}:{compact?:boolean}={}) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  async function updatePassword(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (password.length < 8) {
      setError('Your new password must be at least 8 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }

    setBusy(true);
    const { error } = await createClient().auth.updateUser({ password });

    if (error) {
      setError(error.message);
    } else {
      setPassword('');
      setConfirmPassword('');
      setSuccess('Your password has been updated successfully.');
    }

    setBusy(false);
  }

  const form= <form onSubmit={updatePassword} className="space-y-3 mt-3">
        <input
          className="input"
          type="password"
          autoComplete="new-password"
          aria-label="New password"
          placeholder="New password (8+ characters)"
          minLength={8}
          value={password}
          onChange={e => setPassword(e.target.value)}
          required
        />
        <input
          className="input"
          type="password"
          autoComplete="new-password"
          aria-label="Confirm new password"
          placeholder="Confirm new password"
          minLength={8}
          value={confirmPassword}
          onChange={e => setConfirmPassword(e.target.value)}
          required
        />

        {success && <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm font-semibold text-green-800">{success}</div>}
        {error && <p className="text-sm text-red-600">{error}</p>}

        <button type="submit" disabled={busy} className="btn btn-primary">
          {busy ? 'Updating password...' : 'Update password'}
        </button>
      </form>;
  if(compact)return <details className="card p-4 sm:p-5 group"><summary className="list-none cursor-pointer flex items-center justify-between gap-3"><div><h2 className="font-black text-lg">Password & Security</h2><p className="text-sm text-slate-600 mt-1">Manage your sign-in credentials.</p></div><span className="btn text-sm">Change Password</span></summary>{form}</details>;
  return <div className="card p-6"><h2 className="font-black text-lg">Password</h2><p className="muted mt-1">Change the password you use to sign in to RLTNL Recruiting.</p>{form}</div>;
}
