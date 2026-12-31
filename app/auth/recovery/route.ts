import { clearNormalLogin, clearRecovery, invalidRecovery, recoveryJson, startRecovery, verifiedRecovery } from '@/lib/password-recovery-server';
import { normalizeEmail, passwordProblem } from '@/lib/password-recovery-proof';

export const dynamic = 'force-dynamic';
const REQUESTED = 'If an account exists for this email, a password reset link has been requested. Check your inbox and spam folder. Open the link in the same browser where you requested it.';

export async function GET(request: Request) {
  try {
    if (!await verifiedRecovery(new URL(request.url).origin)) return invalidRecovery();
    return recoveryJson({ ready: true });
  } catch { return recoveryJson({ error: 'Unable to verify the reset link right now. Please try again.' }, 503); }
}
export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  if (request.headers.get('origin') !== origin) return recoveryJson({ error: 'Invalid request. Please reload the page and try again.' }, 403);
  let body: { action?: string; email?: string; password?: string; confirm?: string };
  try { body = await request.json(); } catch { return recoveryJson({ error: 'Invalid request.' }, 400); }
  if (!body || typeof body !== 'object') return recoveryJson({ error: 'Invalid request.' }, 400);
  try {
    if (body.action === 'request') {
      const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return recoveryJson({ error: 'Enter a valid email address.' }, 400);
      }
      const error = await startRecovery(email, origin);
      // Never disclose whether an address has an account. Provider-side email
      // authorization and rate-limit errors may depend on the supplied address.
      if (error && (!error.status || error.status >= 500)) {
        return recoveryJson({ error: 'Unable to request a reset email right now. Please try again later.' }, 503);
      }
      return recoveryJson({ message: REQUESTED });
    }
    if (body.action !== 'update') return recoveryJson({ error: 'Invalid request.' }, 400);
    const problem = passwordProblem(body.password, body.confirm);
    if (problem) return recoveryJson({ error: problem }, 400);
    const recovery = await verifiedRecovery(origin);
    if (!recovery) { await clearRecovery(origin); return invalidRecovery(); }
    const { client, user } = recovery;
    // Recovery changes ONLY the password of the verified existing Auth identity.
    // No signUp, profile, role, membership, invitation, or administrative writes.
    const { data, error } = await client.auth.updateUser({ password: body.password! });
    if (error) {
      if (error.status === 401 || error.status === 403 || error.code === 'session_not_found') {
        await clearRecovery(origin);
        return invalidRecovery();
      }
      if (error.code === 'same_password') return recoveryJson({ error: 'Choose a password different from your current password.' }, 400);
      if (error.code === 'weak_password') return recoveryJson({ error: 'Choose a stronger password and try again.' }, 400);
      return recoveryJson({ error: 'Unable to update your password. Please try again.' }, 503);
    }
    if (data.user?.id !== user.id) { await clearRecovery(origin); return invalidRecovery(); }
    // Revoke this recovery identity's refresh sessions and clear both local
    // cookie namespaces so the next visit is a fresh, ordinary sign-in.
    const signedOut = await client.auth.signOut({ scope: 'global' }).catch(() => ({ error: true }));
    await clearRecovery(origin);
    await clearNormalLogin(origin);
    return recoveryJson({ updated: true, sessionWarning: Boolean(signedOut.error) });
  } catch { return recoveryJson({ error: 'Password recovery is temporarily unavailable. Please try again.' }, 503); }
}
