// Revoke authorization at Google before deleting our local refresh-token record.
// Never log the token or Google's raw response.
export async function revokeGoogleRefreshToken(refreshToken: string): Promise<boolean> {
  try {
    const response = await fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body: new URLSearchParams({token: refreshToken}),
      cache: 'no-store',
      signal: AbortSignal.timeout(10000)
    });
    if (response.ok) return true;
    const result = await response.json().catch(() => ({})) as {error?: string};
    return response.status === 400 && result.error === 'invalid_token';
  } catch { return false; }
}
