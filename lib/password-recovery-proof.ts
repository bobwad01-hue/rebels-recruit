import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const REQUEST_TTL = 60 * 60;
export const GRANT_TTL = 10 * 60;
export const REQUEST_COOKIE = 'rr-recovery-request';
export const GRANT_COOKIE = 'rr-recovery-grant';
export const RECOVERY_AUTH_COOKIE = 'rr-recovery-auth';
export const INVALID_LINK = 'This password reset link is invalid, expired, or has already been used. Request a new link and open it in the same browser where you requested it.';

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
export const digest = (value: string) => createHash('sha256').update(value).digest('base64url');
type Proof = { purpose: 'request' | 'grant'; subject: string; binding: string; expires: number };
function mac(payload: string, key: string) {
  return createHmac('sha256', key).update('rltnl-password-recovery-v1:').update(payload).digest('base64url');
}
export function signProof(proof: Proof, key: string) {
  const payload = Buffer.from(JSON.stringify(proof)).toString('base64url');
  return payload + '.' + mac(payload, key);
}
export function readProof(value: string | undefined, purpose: Proof['purpose'], key: string, now = Date.now()): Proof | null {
  if (!value || value.length > 2048) return null;
  const parts = value.split('.');
  if (parts.length !== 2) return null;
  const [payload, supplied] = parts;
  const expected = mac(payload, key);
  const a = Buffer.from(supplied), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Proof;
    if (p.purpose !== purpose || typeof p.subject !== 'string' || typeof p.binding !== 'string'
      || !Number.isFinite(p.expires) || p.expires <= now) return null;
    return p;
  } catch { return null; }
}
export function requestProof(email: string, key: string, now = Date.now()) {
  return signProof({ purpose: 'request', subject: digest(normalizeEmail(email)), binding: '', expires: now + REQUEST_TTL * 1000 }, key);
}
export function matchesRequest(proof: Proof, email: string) {
  return proof.subject === digest(normalizeEmail(email));
}
export function grantProof(userId: string, accessToken: string, key: string, now = Date.now()) {
  return signProof({ purpose: 'grant', subject: userId, binding: digest(accessToken), expires: now + GRANT_TTL * 1000 }, key);
}
export function matchesGrant(proof: Proof, userId: string, accessToken: string) {
  return proof.subject === userId && proof.binding === digest(accessToken);
}
export function isRecoveryExchange(redirectType: unknown) {
  return redirectType === 'recovery' || redirectType === 'PASSWORD_RECOVERY';
}
export function passwordProblem(password: unknown, confirm: unknown) {
  if (typeof password !== 'string' || password.length < 8) return 'Your new password must be at least 8 characters.';
  if (password.length > 128) return 'Your new password must be no more than 128 characters.';
  if (password !== confirm) return 'The passwords do not match.';
  return null;
}
