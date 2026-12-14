import { NextResponse } from 'next/server';
import { API_URL } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const response = await fetch(`${API_URL}/v1/stats/public`, { cache: 'no-store', signal: AbortSignal.timeout(4000) });
    if (!response.ok) throw new Error('Stats unavailable');
    const { analyses_completed_count, specs_completed_count, substrate_combinations_count } = await response.json();
    if (![analyses_completed_count, specs_completed_count].every(n => Number.isSafeInteger(n) && n >= 0)) {
      throw new Error('Invalid stats');
    }
    return NextResponse.json({
      analysesCompleted: analyses_completed_count + specs_completed_count,
      substrateCombinations: Number.isSafeInteger(substrate_combinations_count) && substrate_combinations_count >= 0 ? substrate_combinations_count : null,
    });
  } catch {
    return NextResponse.json({ error: 'Stats unavailable' }, { status: 503 });
  }
}
