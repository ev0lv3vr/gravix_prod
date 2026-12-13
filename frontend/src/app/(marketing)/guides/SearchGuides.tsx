'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useFormReady } from '@/hooks/useFormReady';
import { guides } from '@/lib/guides';

export function SearchGuides() {
  const ready = useFormReady();
  const [query, setQuery] = useState('');
  const results = guides.filter(g => {
    const text = [g.title, g.intro, ...g.sections.flat()].join(' ').toLowerCase();
    return query.toLowerCase().trim().split(/\s+/).every(word => text.includes(word));
  });
  return (
    <>
      <label className="my-8 block text-slate-300">Search by material, problem or process
        <input disabled={!ready} type="search" placeholder="Try EPDM or cost per bond" value={query} onChange={e => setQuery(e.target.value)}
          className="mt-2 w-full rounded-lg border border-slate-600 bg-slate-900 px-4 py-3 text-white" />
      </label>
      {!results.length && <p role="status">No matching guide. Try a broader search.</p>}
      {results.map(g => (
        <Link href={`/guides/${g.slug}`} key={g.slug} className="block border-t border-slate-700 py-6 hover:text-blue-300">
          <h2 className="text-xl font-semibold">{g.title} →</h2>
          <p className="mt-2 text-slate-400">{g.intro}</p>
        </Link>
      ))}
    </>
  );
}
