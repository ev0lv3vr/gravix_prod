'use client';

import { useSearchParams } from 'next/navigation';

export interface AdminRange {
  range: string;
  startDate?: string;
  endDate?: string;
}

/**
 * Reactive admin date-range read from the URL query string.
 *
 * Uses useSearchParams so that router.replace(...) from the range picker
 * actually re-renders consumers. The previous approach read
 * window.location.search into state on mount/popstate, which never updated on a
 * soft navigation, so range changes silently did nothing.
 */
export function useAdminRange(): AdminRange {
  const sp = useSearchParams();
  return {
    range: sp.get('range') || '7d',
    startDate: sp.get('start_date') || undefined,
    endDate: sp.get('end_date') || undefined,
  };
}
