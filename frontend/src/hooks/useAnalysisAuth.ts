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
  const pending = useRef<T>();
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
      if (raw && Date.now() < Number(id.split(':')[0])) {
        const data = JSON.parse(raw) as T;
        pending.current = data;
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
    const data = pending.current;
    clear();
    setOpen(false);
    void run(data);
  }, [user, loading, planLoading, clear, run]);

  function submit(data: T) {
    if (user) return run(data);
    pending.current = data;
    try {
      const id = `${Date.now() + 30 * 60_000}:${crypto.randomUUID()}`;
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

  return { submit, restored, open, onOpenChange };
}
