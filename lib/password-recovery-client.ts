export async function requestPasswordReset(email: string) {
  try {
    const response = await fetch('/auth/recovery', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      cache: 'no-store', body: JSON.stringify({ action: 'request', email }),
    });
    const result = await response.json();
    return response.ok ? { message: String(result.message || ''), error: '' } : { message: '', error: String(result.error || 'Unable to request a password reset.') };
  } catch { return { message: '', error: 'Unable to request a password reset. Please try again.' }; }
}
