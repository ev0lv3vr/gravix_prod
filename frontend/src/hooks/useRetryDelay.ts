'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';

/** Wait for a server throttle to expire. Never replay a billable request automatically. */
export function useRetryDelay() {
  const [until, setUntil] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const handleThrottle = useCallback((error: unknown) => {
    if (!(error instanceof ApiError) || !error.retryAfter) return;
    setUntil(Date.now() + error.retryAfter * 1000);
    setSeconds(error.retryAfter);
  }, []);

  useEffect(() => {
    if (!until) return;
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setSeconds(left);
      if (!left) setUntil(0);
    }, 500);
    return () => window.clearInterval(timer);
  }, [until]);

  return { seconds, handleThrottle };
}
