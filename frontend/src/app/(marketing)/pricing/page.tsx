'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Footer } from '@/components/layout/Footer';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { AuthModal } from '@/components/auth/AuthModal';
import { useAuth } from '@/contexts/AuthContext';
import { usePlan } from '@/contexts/PlanContext';
import { api } from '@/lib/api';
import { fetchPlanPricing, type PaidPlan, type Quotes } from '@/lib/pricing';

const plans = [
  { key: 'free', label: 'Free', text: 'Use calculators, compare data sheets and download worksheets without an account. Sign in for limited analyses.' },
  { key: 'pro', label: 'Pro', text: 'Investigate failures with guided analysis, review detailed cases and export PDF reports.' },
  { key: 'quality', label: 'Quality', text: 'Add team access and structured 8D investigations to the Pro tools. Includes three seats.' },
  { key: 'enterprise', label: 'Enterprise', text: 'Discuss team size, integration needs and access requirements with us.' },
] as const;

export default function Pricing() {
  const { session, loading } = useAuth();
  const { plan, isLoading } = usePlan();
  const [quotes, setQuotes] = useState<Quotes | null>(null);
  const [selected, setSelected] = useState<PaidPlan | null>(null);
  const [signIn, setSignIn] = useState(false);
  const [busy, setBusy] = useState<PaidPlan | null>(null);
  const [error, setError] = useState(false);

  const refreshQuotes = useCallback(() => {
    setQuotes(null);
    setError(false);
    fetchPlanPricing().then(setQuotes).catch(() => setQuotes({}));
  }, []);

  useEffect(() => {
    refreshQuotes();
    try {
      const pending = sessionStorage.getItem('gravix_review_plan');
      sessionStorage.removeItem('gravix_review_plan');
      if (pending === 'pro' || pending === 'quality') setSelected(pending);
    } catch { /* The buyer can still choose a plan. */ }
  }, [refreshQuotes]);

  function review(key: PaidPlan) {
    setSelected(key);
    setError(false);
    if (quotes && !quotes[key]) refreshQuotes();
  }

  function signInToReview(key: PaidPlan) {
    try { sessionStorage.setItem('gravix_review_plan', key); } catch { /* optional */ }
    setSignIn(true);
  }

  function closeSignIn() {
    setSignIn(false);
    try { sessionStorage.removeItem('gravix_review_plan'); } catch { /* optional */ }
  }

  const offer = selected && quotes?.[selected];
  const label = selected === 'quality' ? 'Quality' : 'Pro';
  const checkingAccount = loading || (!!session && isLoading);
  const subscribed = !!session && plan !== 'free';

  async function checkout(key: PaidPlan) {
    const quote = quotes?.[key];
    if (!quote || busy || checkingAccount || subscribed) return;
    if (!session?.access_token) {
      signInToReview(key);
      return;
    }
    setBusy(key);
    setError(false);
    try {
      const data = await api.createCheckoutSession({
        price_id: quote.price_id,
        success_url: `${window.location.origin}/dashboard?checkout=success`,
        cancel_url: `${window.location.origin}/pricing?checkout=cancel`,
      });
      if (new URL(data.checkout_url).origin !== 'https://checkout.stripe.com') {
        throw new Error('Invalid checkout destination');
      }
      window.location.assign(data.checkout_url);
    } catch {
      setError(true);
      setBusy(null);
    }
  }

  const action = 'mt-6 block w-full rounded-lg bg-blue-600 px-3 py-3 text-center font-semibold hover:bg-blue-500 disabled:opacity-50';
  return (
    <>
      <main className="mx-auto min-h-[65vh] max-w-7xl px-6 py-16">
        <h1 className="text-4xl font-bold tracking-tight">Plans for adhesive engineering</h1>
        <p className="mb-10 mt-4 text-lg text-slate-300">Start with the free tools. Paid subscriptions renew monthly. Review your total in Stripe before paying.</p>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {plans.map(({ key, label, text }) => {
            const paid = key === 'pro' || key === 'quality';
            const quote = paid ? quotes?.[key] : undefined;
            const price = key === 'free' ? '$0' : key === 'enterprise' ? 'Custom'
              : quote ? `$${quote.monthly.toLocaleString('en-US', { maximumFractionDigits: 2 })} / mo`
              : quotes ? 'Price unavailable' : 'Checking price…';
            return (
              <article key={key} className="flex flex-col rounded-xl border border-slate-700 bg-[#111B2E] p-6">
                <h2 className="text-xl font-semibold">{label}</h2>
                <p className="my-4 font-mono text-xl text-blue-300">{price}</p>
                <p className="grow leading-7 text-slate-300">{text}</p>
                {key === 'free' ? <Link href="/calculators" className={action}>Use free tools</Link>
                  : key === 'enterprise' ? <Link href="/contact" className={action}>Contact us</Link>
                  : subscribed ? <Link href="/settings" className={action}>Manage subscription</Link>
                  : <button className={action} data-testid={`upgrade-${key}`} onClick={() => review(key)}>
                      Upgrade to {label}
                    </button>}
              </article>
            );
          })}
        </div>
        {quotes && (!quotes.pro || !quotes.quality) && <p className="mt-5 text-slate-300">We could not confirm every price. <Link href="/contact" className="text-blue-300 underline">Contact us</Link> for current terms.</p>}
        <p className="mt-6 text-sm text-slate-400">Prices in USD. Manage billing through account settings. Technical recommendations require validation on your parts.</p>
      </main>
      <Dialog open={!!selected && !signIn} onOpenChange={open => { if (!open && !busy) setSelected(null); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl bg-brand-800">
          <DialogTitle>Upgrade to {label}</DialogTitle>
          <DialogDescription>
            {subscribed ? 'Your account already has a subscription.'
              : offer ? `$${offer.monthly.toFixed(2)} USD per month. Your subscription renews monthly. Review the final total in Stripe before paying.`
              : quotes ? 'We could not verify the Stripe price for this plan. Checkout is paused. You have not been charged.'
              : 'Confirming the monthly price with Stripe…'}
          </DialogDescription>
          {subscribed ? <Link href="/settings" className={action}>Manage subscription</Link> : <>
            {error && <p role="alert" className="text-amber-200">Checkout could not start. Recheck the price and try again.</p>}
            <button className={action} disabled={!offer || !!busy || checkingAccount || error}
              onClick={() => selected && checkout(selected)}>
              {busy ? 'Opening Stripe…' : !offer ? 'Checkout unavailable' : session ? 'Continue to Stripe' : 'Sign in to continue'}
            </button>
            {!session && selected && quotes && !offer && (
              <button onClick={() => signInToReview(selected)} className="text-blue-300 hover:underline">
                Already subscribed? Sign in to check your plan
              </button>
            )}
            {quotes && (!offer || error) && (
              <div className="flex flex-wrap justify-between gap-4 text-blue-300">
                <button onClick={refreshQuotes}>Recheck price</button>
                <Link href="/contact">Request current pricing →</Link>
              </div>
            )}
          </>}
        </DialogContent>
      </Dialog>
      <AuthModal open={signIn} onOpenChange={closeSignIn} />
      <Footer />
    </>
  );
}
