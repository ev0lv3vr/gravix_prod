'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { isReturnCode } from '@/lib/emailSignIn';
import { supabase } from '@/lib/supabase';

export function EmailCode({ email, reset = false, next }: {
  email: string;
  reset?: boolean;
  next?: string;
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function verify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !supabase) return;
    const token = code.trim();
    if (!isReturnCode(token) && !/^\d{6,10}$/.test(token)) {
      setError('Enter the code from your email or the Gravix window that opened from it.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      // Only the requesting browser can redeem a transferred authorization code.
      const response = isReturnCode(token)
        ? await supabase.auth.exchangeCodeForSession(token)
        : await supabase.auth.verifyOtp({ email, token, type: reset ? 'recovery' : 'email' });
      setCode('');
      if (response.error || !response.data.session) {
        setError(response.error?.status === 429
          ? 'Too many attempts. Wait before trying again.'
          : 'This code didn’t work. Use the newest code in the tab where you requested it.');
        return;
      }
      // Modal callers resume their existing draft via the auth subscription.
      if (reset || next) window.location.replace(reset ? '/auth/reset' : next!);
    } catch {
      setError('Unable to verify your code. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={verify} className="mt-5 space-y-3 text-left">
      <label className="block text-sm font-medium text-white">
        One-time code
        <Input value={code} onChange={e => setCode(e.target.value)} autoComplete="one-time-code"
          autoCapitalize="none" spellCheck={false} required maxLength={48}
          className="mt-2 h-12 text-base" placeholder="Enter or paste your code" />
      </label>
      <p className="text-sm leading-5 text-slate-300">
        If the link opened in another browser, copy the code from that Gravix window and paste it here.
      </p>
      {error && <p role="alert" className="text-sm text-amber-300">{error}</p>}
      <Button type="submit" disabled={busy || !code.trim()} className="h-12 w-full">
        {busy ? 'Verifying…' : 'Verify code'}
      </Button>
    </form>
  );
}
