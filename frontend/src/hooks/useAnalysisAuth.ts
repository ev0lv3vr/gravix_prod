'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { usePlan } from '@/contexts/PlanContext';

/**
 * Keep the pending request in memory for password sign-in and across the
 * provider round trip for OAuth. Only the submitting tab may resume it.
 * Cancelled and expired requests must never run on a later sign-in.
 */
export function useAnalysisAuth<T>(tool: 'spec' | 'failure', run: (data: T) => Promise<void>) {
  const { user, loading } = useAuth();
  const { isLoading: planLoading } = usePlan();
  const [open, setOpen] = useState(false);
  const [restored, setRestored] = useState<T>();
  const [incomplete, setIncomplete] = useState(false);
  const pending = useRef<{ data: T; complete: boolean; expires: number }>();
  const key = `gravix_${tool}_form`;
  const intent = `${key}_intent`;

  const clear = useCallback(() => {
    pending.current = undefined;
    try {
      const id = sessionStorage.getItem(intent);
      if (id && localStorage.getItem(intent) === id) {
        localStorage.removeItem(key);
        localStorage.removeItem(intent);
      }
      sessionStorage.removeItem(intent);
    } catch { /* Storage may be unavailable. */ }
  }, [intent, key]);

  useEffect(() => {
    try {
      const id = sessionStorage.getItem(intent);
      if (!id || id !== localStorage.getItem(intent)) return;
      const raw = localStorage.getItem(key);
      const [deadline, , mode] = id.split(':');
      const expires = Number(deadline);
      if (raw && Date.now() < expires) {
        const data = JSON.parse(raw) as T;
        pending.current = { data, complete: mode === 'submit', expires };
        setIncomplete(mode !== 'submit');
        setRestored(data);
        setOpen(true);
      } else {
        localStorage.removeItem(key);
        localStorage.removeItem(intent);
        sessionStorage.removeItem(intent);
      }
    } catch { /* A missing draft must not block the form. */ }
  }, [intent, key]);

  useEffect(() => {
    if (!user || loading || planLoading || !pending.current) return;
    const { data, complete, expires } = pending.current;
    clear();
    setOpen(false);
    if (complete && Date.now() < expires) void run(data);
  }, [user, loading, planLoading, clear, run]);

  function submit(data: T, complete = true) {
    if (user) {
      if (complete) return run(data);
      return;
    }
    const expires = Date.now() + 30 * 60_000;
    setIncomplete(!complete);
    pending.current = { data, complete, expires };
    try {
      const id = `${expires}:${crypto.randomUUID()}:${complete ? 'submit' : 'draft'}`;
      sessionStorage.setItem(intent, id);
      localStorage.setItem(key, JSON.stringify(data));
      localStorage.setItem(intent, id);
    } catch { /* In-tab sign-in still works without persistent storage. */ }
    setOpen(true);
  }

  function onOpenChange(next: boolean) {
    if (!next) clear();
    setOpen(next);
  }

  return { submit, restored, open, onOpenChange, incomplete };
}
