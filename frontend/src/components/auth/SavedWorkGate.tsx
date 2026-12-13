'use client';

import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { AuthModal } from './AuthModal';
import { Button } from '@/components/ui/button';

export function SavedWorkGate({ children, investigations }: {
  children: React.ReactNode;
  investigations: boolean;
}) {
  const { user, loading } = useAuth();
  const [open, setOpen] = useState(true);
  if (loading) return <p role="status" className="p-8 text-center text-slate-300">Checking your session…</p>;
  // Never mount a private view before session restoration. A change of account
  // must also discard the previous account's in-memory records and PDF URLs.
  if (user) return <div key={user.id}>{children}</div>;
  return (
    <section className="mx-auto max-w-lg px-6 py-16 text-center">
      <h1 className="text-2xl font-semibold text-white">
        {investigations ? '8D investigations' : 'Analysis history'}
      </h1>
      <p className="my-5 text-slate-300">Sign in to open your saved work. You’ll return to this page.</p>
      <Button className="min-h-11" onClick={() => setOpen(true)}>Sign in to continue</Button>
      <AuthModal open={open} onOpenChange={setOpen} />
    </section>
  );
}
