import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { supplierLinks } from '@/lib/production';
import { Worksheet } from './Worksheet';

export const metadata = {
  title: 'Adhesive consumption and cost per bond calculator',
  description: 'Estimate adhesive use, cost per bond and stock to order using measured production trial data. Download a free qualification worksheet.',
};

export default function Calculators() {
  return (
    <>
      <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <p className="font-mono text-xs uppercase tracking-widest text-sky-300">Production planning</p>
        <h1 className="my-4 text-4xl font-bold tracking-tight sm:text-5xl">Adhesive usage &amp; cost per bond</h1>
        <p className="max-w-3xl leading-7 text-slate-300">
          Enter a representative trial. Include adhesive lost to rejects, setup and purging. Use one grade and bottle size throughout.
          {' '}<Link href="/guides/adhesive-consumption" className="text-blue-300 underline">See the method</Link>
        </p>
        <Worksheet />
        <aside id="supply" className="scroll-mt-16 border-t border-slate-700 py-8">
          <h2 className="text-2xl font-semibold">Need cyanoacrylate for a trial or production?</h2>
          <p className="mt-3 max-w-3xl leading-7 text-slate-300">
            Gravix and Glue Masters share ownership. Glue Masters may earn revenue from purchases.
            These optional links carry referral tags only. Your estimates stay here. A product still needs to pass your own qualification.
          </p>
          <div className="my-5 flex flex-wrap gap-3">
            {supplierLinks.map(link => (
              <a key={link.href} href={link.href} rel="sponsored noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-4 py-3 font-medium text-blue-200 hover:border-blue-400">
                {link.label} <ArrowUpRight size={16} />
              </a>
            ))}
          </div>
          <p className="text-sm text-slate-400">Opens Glue Masters. Its production trial form requests a phone number. The case quote form offers a written reply.</p>
        </aside>
      </main>
      <Footer />
    </>
  );
}
