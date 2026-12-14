import type { MetadataRoute } from 'next';
import { APP_URL } from '@/lib/env';
import { products, productPath } from '@/lib/catalog';
import { guides } from '@/lib/guides';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    '', '/calculators', '/products', '/guides', '/pricing', '/about', '/contact', '/privacy', '/terms',
    ...products.map(p => productPath(p.code)),
    ...guides.map(g => `/guides/${g.slug}`),
  ].map(path => ({ url: APP_URL + path }));
}
