'use client';

import { useState } from 'react';
import { useFormReady } from '@/hooks/useFormReady';
import Link from 'next/link';
import { materials, shortlist } from '@/lib/catalog';
import { Evidence } from '@/components/products/Evidence';

export function Explorer() {
  const ready = useFormReady();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const results = shortlist(a, b);
  return (
    <>
      <div className="mb-6 flex flex-wrap items-end gap-5">
        {['Substrate A', 'Substrate B'].map((label, index) => (
          <label key={label} className="grow text-sm font-medium text-slate-300">{label}
            <select disabled={!ready} className="mt-2 block w-full rounded-lg border border-slate-600 bg-slate-900 px-4 py-3 text-base text-white"
              value={index ? b : a} onChange={e => (index ? setB : setA)(e.target.value)}>
              <option value="">All materials</option>
              {materials.map(m => <option key={m}>{m}</option>)}
            </select>
          </label>
        ))}
        <button disabled={!ready} onClick={() => { setA(''); setB(''); }} className="py-3 text-blue-300">Clear filters</button>
      </div>
      <p role="status" className="mb-6 text-slate-300">
        {results.length ? `${results.length} of 3 data sheets cover the selected materials individually. Joint compatibility is unverified.`
          : 'No reviewed sheet covers this selection. Suitability is unknown. Ask a supplier for evidence on your exact materials.'}
      </p>
      <div className="grid gap-4 md:grid-cols-3">
        {results.map(p => <Evidence key={p.code} product={p} selected={[a,b]} />)}
      </div>
      <p className="mt-8 text-slate-300">Need to narrow the options further? <Link href="/tool" className="text-blue-300 underline">Open the specification engine</Link></p>
    </>
  );
}
