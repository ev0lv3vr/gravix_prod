'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { MailCheck, MailPlus, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HydratedForm } from '@/components/forms/HydratedForm';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { PREVIEW_OFFLINE } from '@/lib/env';

export function RetryLink({ next, missingVerifier }: { next: string; missingVerifier: boolean }) {
  const { user, loading, sendMagicLink, resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const reset = next === '/auth/reset';
  const sent = state === 'sent';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || state === 'sending' || sent || PREVIEW_OFFLINE) return;
    setState('sending');
    try {
      const result = reset ? await resetPassword(email.trim()) : await sendMagicLink(email.trim(), next);
      setState(result.error ? 'failed' : 'sent');
    } catch {
      setState('failed');
    }
  }

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-brand-900 px-4 py-8">
      <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-brand-800 p-5 sm:p-8">
        <Link href="/" className="inline-flex min-h-11 items-center font-mono font-bold tracking-wide text-white">GRAVIX</Link>
        <div className="mb-4 mt-2 text-blue-400" aria-hidden="true">
          {sent ? <MailCheck size={30} /> : <MailPlus size={30} />}
        </div>
        {user && !reset ? (
          <>
            <h1 className="mb-5 text-xl font-semibold text-white">You’re already signed in</h1>
            <Button asChild className="h-12 w-full"><Link href={next}>Continue</Link></Button>
          </>
        ) : sent ? (
          <div role="status">
            <h1 className="text-xl font-semibold text-white">Check your inbox</h1>
            <p className="mt-3 text-sm leading-6 text-slate-300">
              Open the newest link in this browser. If your email app opens links in a separate window,
              choose this browser from its menu.
            </p>
          </div>
        ) : (
          <>
            <h1 className="text-xl font-semibold text-white">
              {reset ? 'Request a new reset link' : 'Get a new sign-in link'}
            </h1>
            <p className="mt-3 text-sm leading-6 text-slate-300">
              {missingVerifier
                ? 'This browser couldn’t find the original request. This can happen when you switch devices or open a link inside an email app.'
                : 'This link may have expired or already been used.'}
            </p>
            {PREVIEW_OFFLINE ? (
              <p role="alert" className="mt-4 text-sm text-slate-300">Sign-in is unavailable in this preview.</p>
            ) : (
              <HydratedForm onSubmit={submit} className="mt-5 space-y-3">
                <label htmlFor="retry-email" className="block text-sm font-medium text-white">Email address</label>
                <Input id="retry-email" type="email" autoComplete="email" required value={email}
                  onChange={e => setEmail(e.target.value)} className="h-12 text-base" />
                <p className="text-sm leading-5 text-slate-300">Open the newest link on this device in this browser.</p>
                {state === 'failed' && (
                  <p role="alert" className="text-sm text-amber-300">We couldn’t send a link. Check the address and try again in a minute.</p>
                )}
                <Button className="h-12 w-full gap-2" type="submit" disabled={loading || state === 'sending'}>
                  {state === 'sending' ? 'Sending…' : reset ? 'Send reset link' : 'Send new link'}
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Button>
              </HydratedForm>
            )}
          </>
        )}
        <Link href="/" className="mt-4 inline-flex min-h-11 items-center text-sm text-blue-300 hover:underline">
          Back to Gravix
        </Link>
      </section>
    </main>
  );
}
