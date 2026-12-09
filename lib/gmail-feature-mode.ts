// Send-only Gmail release. Keep this false until restricted-scope verification
// and security assessment requirements are reviewed and approved.
// Both browser UI and server routes import this constant.
export const GMAIL_INBOX_MONITORING_ENABLED = false;

export const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
export function isSendOnlyGmailScope(scope: string | null | undefined): boolean {
  const grants = new Set((scope || '').trim().split(/\s+/).filter(Boolean));
  return grants.size === 1 && grants.has(GMAIL_SEND_SCOPE);
}
