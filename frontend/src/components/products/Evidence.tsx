import Link from 'next/link';
import { dataSheet, productPath, type Product } from '@/lib/catalog';

export function Evidence({ product, selected }: { product: Product; selected?: string[] }) {
  const p = product;
  return (
    <article className="rounded-xl border border-slate-700 bg-[#111B2E] p-6">
      <p className="font-mono text-xs uppercase tracking-widest text-slate-400">Henkel</p>
      <h2 className="mt-2 text-2xl font-bold">
        {selected ? <Link href={productPath(p.code)} className="inline-flex min-h-11 items-center hover:text-blue-300">LOCTITE {p.code} ↗</Link> : 'Manufacturer data'}
      </h2>
      <p className="mt-2 text-slate-300">Ethyl cyanoacrylate</p>
      <p className="mt-6 text-xs uppercase tracking-wider text-sky-300">Viscosity at 25 °C</p>
      <p className="my-1 font-mono text-xl">{p.viscosity} mPa·s</p>
      <p className="text-sm text-slate-400">Brookfield LVF, spindle 1, {p.rpm} rpm</p>
      <h3 className="mb-3 mt-6 text-xs uppercase tracking-wider text-sky-300">Fixture time in seconds</h3>
      <dl>
        {Object.entries(p.fixture).sort(([a], [b]) => a.localeCompare(b, 'en')).map(([name, time]) => (
          <div key={name} className={`flex flex-wrap justify-between gap-1 border-t border-slate-700 py-2 text-sm ${selected?.includes(name) ? 'font-semibold text-sky-200' : 'text-slate-300'}`}>
            <dt>{name}</dt><dd className="font-mono">{time}</dd>
          </div>
        ))}
      </dl>
      <a href={dataSheet(p.code)} className="mt-5 flex min-h-11 items-center text-sm text-blue-300 underline">Henkel TDS · {p.revision} · PDF</a>
    </article>
  );
}

export function Conditions() {
  return (
    <div className="my-6 max-w-4xl space-y-3 leading-7 text-slate-300">
      <p>Henkel reports fixture time to 0.1 N/mm² shear strength at 22 °C and 50% relative humidity. Full cure and service strength require separate checks. Viscosity test speeds vary.</p>
      <p>Confirm the exact formulation, surface preparation and current regional data and safety sheets. For LOCTITE 406 check the manufacturing dates in the sheet. <Link href="/guides/production-trial" className="text-blue-300 underline">Plan a controlled trial</Link>.</p>
    </div>
  );
}
