'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { readEmailAction, type EmailAction } from '@/lib/emailSignIn';
import { supabase } from '@/lib/supabase';

export function ConfirmEmail() {
  const { loading, user } = useAuth();
  const [action, setAction] = useState<EmailAction | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    // Fragments never reach server logs. Remove the value from browser history
    // before displaying the confirmation screen. A GET must never spend a link.
    const parsed = readEmailAction(window.location.hash, window.location.origin);
    window.history.replaceState(window.history.state, '', '/auth/confirm');
    setAction(parsed);
  }, []);

  const title = 'text-xl font-semibold text-white';
  if (action === undefined || loading) return <p role="status">Checking your sign-in…</p>;
  if (!action || !supabase) return (
    <>
      <h1 className={title}>This link is incomplete</h1>
      <p>Open the newest Gravix email or enter its code in your original tab.</p>
      <Button asChild className="h-12 w-full"><Link href="/history">Go to sign in</Link></Button>
    </>
  );

  if (action.type === 'transfer') {
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(action.code);
        setCopied(true);
      } catch {
        setError('Select the code above and copy it manually.');
      }
    };
    return (
      <>
        <h1 className={title}>Finish in your original Gravix tab</h1>
        <p>Your email opened in a different browser. Copy this one-time code into the tab where you requested the link.</p>
        <code className="block select-all break-all rounded-lg border border-slate-700 bg-brand-900 p-3 text-base text-white">{action.code}</code>
        <Button className="h-12 w-full" onClick={copy}>{copied ? 'Code copied' : 'Copy one-time code'}</Button>
        {error && <p role="alert">{error}</p>}
        <p className="text-sm">Only use this on Gravix. Never share the code with anyone. If you didn’t request this, close this page.</p>
      </>
    );
  }

  const { type, next, token } = action;
  const reset = type === 'recovery';
  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await supabase.auth.verifyOtp({ token_hash: token, type });
      if (!result.error && result.data.session) {
        window.location.replace(next);
        return;
      }
      setError('This link has expired or was already used. Check your original tab or open the newest email.');
    } catch {
      setError('Could not reach Gravix. Check your connection and try again.');
    }
    setBusy(false);
  }

  return (
    <>
      <h1 className={title}>{reset ? 'Reset your Gravix password' : 'Sign in to Gravix'}</h1>
      <p>{user ? 'Continuing will use the account from this email.' : 'Continue only if you requested this email. Otherwise close this page.'}</p>
      <Button className="h-12 w-full" onClick={confirm} disabled={busy}>
        {busy ? 'Verifying…' : reset ? 'Continue to password reset' : 'Continue to Gravix'}
      </Button>
      {error && <p role="alert" className="text-amber-300">{error}</p>}
      <Link className="inline-flex min-h-11 items-center text-sm text-blue-300 hover:underline" href={user ? '/dashboard' : '/'}>Back to Gravix</Link>
    </>
  );
}
