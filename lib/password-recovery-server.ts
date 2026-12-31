import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  GRANT_COOKIE, GRANT_TTL, INVALID_LINK, RECOVERY_AUTH_COOKIE, REQUEST_COOKIE, REQUEST_TTL,
  grantProof, isRecoveryExchange, matchesGrant, matchesRequest, readProof, requestProof, normalizeEmail,
} from './password-recovery-proof';

const NO_STORE = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' };
export const recoveryJson = (body: object, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });
function signingKey() {
  const key = process.env.PASSWORD_RECOVERY_SIGNING_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('Password recovery signing key is unavailable.');
  return key;
}
function cookieBase(origin: string) {
  return { path: '/auth', httpOnly: true, sameSite: 'lax' as const, secure: new URL(origin).protocol === 'https:' };
}
function recoveryAuthName(name: string) {
  return name === RECOVERY_AUTH_COOKIE || name.startsWith(RECOVERY_AUTH_COOKIE + '-') || name.startsWith(RECOVERY_AUTH_COOKIE + '.');
}
async function recoveryClient(origin: string) {
  const jar = await cookies();
  // A separate cookie namespace means email recovery never creates a normal app session.
  // The browser cannot read these session or verifier cookies.
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { storageKey: RECOVERY_AUTH_COOKIE },
    cookieOptions: { name: RECOVERY_AUTH_COOKIE, ...cookieBase(origin) },
    cookies: {
      getAll: () => jar.getAll().filter(({ name }) => recoveryAuthName(name)),
      setAll: entries => {
        for (const { name, value, options } of entries) {
          const ttl = name.includes('code-verifier') ? REQUEST_TTL : GRANT_TTL;
          jar.set(name, value, { ...options, ...cookieBase(origin), maxAge: options.maxAge === 0 || !value ? 0 : ttl });
        }
      },
    },
  });
}
export async function clearRecovery(origin: string) {
  const jar = await cookies();
  const names = new Set([REQUEST_COOKIE, GRANT_COOKIE, ...jar.getAll().filter(({ name }) => recoveryAuthName(name)).map(({ name }) => name)]);
  for (const name of names) jar.set(name, '', { ...cookieBase(origin), maxAge: 0 });
}
export async function startRecovery(email: string, origin: string) {
  const key = signingKey();
  await clearRecovery(origin);
  const auth = await recoveryClient(origin);
  // Preserve the existing registered redirect URL, but isolate the PKCE verifier.
  const result = await auth.auth.resetPasswordForEmail(normalizeEmail(email), {
    redirectTo: origin + '/auth/callback?next=/reset-password',
  });
  if (!result.error) {
    const jar = await cookies();
    jar.set(REQUEST_COOKIE, requestProof(email, key), { ...cookieBase(origin), maxAge: REQUEST_TTL });
  } else {
    await clearRecovery(origin);
  }
  return result.error;
}
function resetRedirect(origin: string, valid: boolean) {
  return NextResponse.redirect(new URL(valid ? '/reset-password' : '/reset-password?error=invalid_link', origin), { headers: NO_STORE });
}
export async function redeemRecoveryLink(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const jar = await cookies();
  const key = signingKey();
  const pending = readProof(jar.get(REQUEST_COOKIE)?.value, 'request', key);
  const code = url.searchParams.get('code');
  // An ordinary session, a Google OAuth code, or an error-only URL is never recovery proof.
  if (!pending || !code || url.searchParams.has('error') || url.searchParams.has('error_code')) {
    await clearRecovery(origin);
    return resetRedirect(origin, false);
  }
  const auth = await recoveryClient(origin);
  const flowId = url.searchParams.get('sb_flow_id');
  // Newer SDKs may provide a flow ID for PKCE. Older SDKs ignore the optional argument.
  const exchange = auth.auth.exchangeCodeForSession as (code: string, opts?: { flowId: string }) => ReturnType<typeof auth.auth.exchangeCodeForSession>;
  const { data, error } = await exchange.call(auth.auth, code, flowId ? { flowId } : undefined);
  if (error || !data.session || !data.user || !isRecoveryExchange((data as { redirectType?: unknown }).redirectType) ||
      !data.user.email || !matchesRequest(pending, data.user.email)) {
    if (data.session) await auth.auth.signOut({ scope: 'local' });
    await clearRecovery(origin);
    return resetRedirect(origin, false);
  }
  // The successful, single-use Supabase code exchange consumes the request.
  jar.set(REQUEST_COOKIE, '', { ...cookieBase(origin), maxAge: 0 });
  jar.set(GRANT_COOKIE, grantProof(data.user.id, data.session.access_token, key), { ...cookieBase(origin), maxAge: GRANT_TTL });
  return resetRedirect(origin, true);
}
export async function verifiedRecovery(origin: string) {
  const jar = await cookies();
  const proof = readProof(jar.get(GRANT_COOKIE)?.value, 'grant', signingKey());
  if (!proof) return null;
  const client = await recoveryClient(origin);
  // The session cookie itself is untrusted. Verify the actual token against Supabase Auth.
  const { data: { session }, error: sessionError } = await client.auth.getSession();
  if (sessionError || !session || !matchesGrant(proof, proof.subject, session.access_token)) return null;
  const { data: { user }, error } = await client.auth.getUser(session.access_token);
  if (error || !user || !matchesGrant(proof, user.id, session.access_token)) return null;
  return { client, user };
}
export function invalidRecovery() {
  return recoveryJson({ error: INVALID_LINK, expired: true }, 401);
}
export async function clearNormalLogin(origin: string) {
  // Only remove the ordinary session from THIS browser; recovery global sign-out
  // applies exclusively to the recovered identity.
  const jar = await cookies();
  const ref = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split('.')[0];
  const base = 'sb-' + ref + '-auth-token';
  for (const { name } of jar.getAll()) {
    if (name === base || name.startsWith(base + '.') || name === base + '-code-verifier') {
      jar.set(name, '', { path: '/', sameSite: 'lax', secure: new URL(origin).protocol === 'https:', maxAge: 0 });
    }
  }
}
