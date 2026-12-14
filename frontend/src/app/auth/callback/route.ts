import { isReturnCode } from '@/lib/emailSignIn';
import { authReturnPath } from '@/lib/authReturn';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const redirect = (url: URL) => NextResponse.redirect(url, {
    headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  });
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return redirect(new URL('/auth/error', origin));
  }
  const code = searchParams.get('code');
  const token_hash = searchParams.get('token_hash');
  const type = searchParams.get('type');
  const next = authReturnPath(searchParams.get('next') ?? '');

  // Preserve only the allowlisted destination. Never carry the code, token or
  // upstream error text into a retry page or a subsequent email.
  function retry(missingVerifier = false) {
    const url = new URL('/auth/error', origin);
    if (next !== '/dashboard') url.searchParams.set('next', next);
    if (missingVerifier) url.searchParams.set('reason', 'browser');
    return redirect(url);
  }

  const cookieStore = cookies();

  const supabase = createServerClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        },
      },
    }
  );

  // OAuth callback (Google) — uses code exchange
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return redirect(new URL(next, origin));
    }
    if (error.code === 'pkce_code_verifier_not_found' && isReturnCode(code)) {
      // The provider code was never exchanged. It still requires the original
      // browser's verifier. Never pass the upstream query or the verifier on.
      const finish = new URL('/auth/confirm', origin);
      finish.hash = new URLSearchParams({ transfer: code }).toString();
      return redirect(finish);
    }
    return retry(error.code === 'pkce_code_verifier_not_found');
  }

  // Email confirmation / password reset — uses token_hash
  if (token_hash && type && ['email', 'signup', 'magiclink', 'recovery', 'invite', 'email_change'].includes(type)) {
    const { error } = await supabase.auth.verifyOtp({
      type: type as 'email' | 'signup' | 'magiclink' | 'recovery' | 'invite' | 'email_change',
      token_hash,
    });

    if (!error) {
      return redirect(new URL(next, origin));
    }
  }

  return retry();
}
