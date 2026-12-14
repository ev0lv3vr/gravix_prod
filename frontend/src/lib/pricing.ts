import { API_URL } from './env';

export type PaidPlan = 'pro' | 'quality';
export type Price = { monthly: number; price_id: string };
export type Quotes = Partial<Record<PaidPlan, Price>>;

export async function fetchPlanPricing(): Promise<Quotes> {
  const response = await fetch(`${API_URL}/api/pricing/plans`, {
    cache: 'no-store', signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error('Pricing unavailable');
  const data = await response.json();
  if (data.source !== 'stripe' || data.currency !== 'usd') return {};
  const quotes: Quotes = {};
  for (const key of ['pro', 'quality'] as const) {
    const price = data.plans?.[key];
    if (typeof price?.price_id === 'string' && price.price_id.trim() &&
        Number.isFinite(price.monthly) && price.monthly > 0) {
      quotes[key] = price;
    }
  }
  return quotes;
}
