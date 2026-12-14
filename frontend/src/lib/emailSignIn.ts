import { authReturnPath } from './authReturn';

// A Supabase authorization code is only redeemable with the PKCE verifier
// from the browser that requested it. Never accept a URL or session token.
export const isReturnCode = (s: string) =>
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s);

export function deliveryError(error: { status?: number; code?: string }) {
  if (error.status === 429 || error.code === 'over_email_send_rate_limit') {
    return 'Email delivery is temporarily limited. Please wait before trying again, or use your password.';
  }
  return 'We couldn’t send the email. Check the address and try again later.';
}

export type EmailAction =
  | { type: 'transfer'; code: string }
  | { type: 'email' | 'recovery'; token: string; next: string };

export function readEmailAction(fragment: string, origin: string): EmailAction | null {
  const params = new URLSearchParams(fragment.slice(1));
  const code = params.get('transfer') || '';
  if (isReturnCode(code) && params.size === 1) return { type: 'transfer', code };
  const token = params.get('token_hash') || '';
  const type = params.get('type');
  if (params.has('transfer') || params.getAll('token_hash').length !== 1 ||
      params.getAll('type').length !== 1 || !/^[a-zA-Z0-9_-]{32,256}$/.test(token)) return null;
  if (type === 'recovery') return { type, token, next: '/auth/reset' };
  if (type !== 'email') return null;

  let next = '/dashboard';
  try {
    const callback = new URL(params.get('return_to') || '');
    if (callback.origin === origin && callback.pathname === '/auth/callback') {
      const path = authReturnPath(callback.searchParams.get('next') || '');
      if (path !== '/auth/reset') next = path;
    }
  } catch { /* An absent or invalid destination falls back to the dashboard. */ }
  return { type, token, next };
}
