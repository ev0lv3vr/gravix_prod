/**
 * Resolve a Stripe price ID from a NEXT_PUBLIC_* env var name.
 *
 * Next.js only inlines `process.env.NEXT_PUBLIC_X` when the property is
 * referenced statically. A dynamic lookup like `process.env[key]` is NOT
 * inlined into the client bundle and always evaluates to undefined in the
 * browser, which made checkout fall back to the default (Pro) price for every
 * plan. Reference each variable statically here so the values are baked in.
 */
export function resolveStripePriceId(envKey: string): string | undefined {
  switch (envKey) {
    case 'NEXT_PUBLIC_STRIPE_PRICE_ID_PRO':
      return process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_PRO || undefined;
    case 'NEXT_PUBLIC_STRIPE_PRICE_ID_QUALITY':
      return process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_QUALITY || undefined;
    case 'NEXT_PUBLIC_STRIPE_PRICE_ID_TEAM':
      return process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_TEAM || undefined;
    default:
      return undefined;
  }
}
