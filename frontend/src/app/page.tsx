import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Calculator, Layers3, ScanSearch } from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { guides } from '@/lib/guides';
import { BondDiagram } from '@/components/BondDiagram';

const tools = [
  { icon: Calculator, href: '/calculators', title: 'Plan a production run',
    text: 'Turn trial usage into cost per bond, bottles to order and a qualification worksheet.' },
  { icon: Layers3, href: '/products', title: 'Compare adhesives',
    text: 'Select two substrates. See which data sheets cover both and compare test conditions.' },
  { icon: ScanSearch, href: '/failure', title: 'Analyze a failure',
    text: 'Describe a failed joint, explore possible causes and identify what to test next.' },
];

export default function Home() {
  return (
    <>
      <Header />
      <main>
        <section className="border-b border-slate-700/60 bg-[radial-gradient(ellipse_at_76%_50%,#12335a_0%,transparent_54%)]">
          <div className="mx-auto grid max-w-7xl items-center gap-4 px-6 py-12 sm:px-10 lg:grid-cols-[1.06fr_1fr] lg:py-16">
            <div>
              <p className="flex items-center gap-3 font-mono text-xs uppercase tracking-[.17em] text-sky-300">
                <span className="h-px w-9 bg-sky-400" /> Adhesive engineering
              </p>
              <h1 className="mt-6 font-sans text-[clamp(2.25rem,10.5vw,3.25rem)] font-bold leading-[1.04] tracking-[-.055em] text-white sm:text-6xl xl:text-7xl">
                Plan the bond.<br /><span className="text-blue-400">Know the cost.</span>
              </h1>
              <p className="mt-6 max-w-lg text-lg leading-8 text-slate-300">
                Compare industrial adhesives, estimate cost per bond and trace failures from the first sample to the production line.
              </p>
              <div className="mt-8 flex flex-wrap gap-3 font-semibold">
                <Link href="/calculators" className="inline-flex w-full items-center justify-center gap-3 rounded-lg bg-blue-600 sm:w-auto px-5 py-3 text-white hover:bg-blue-500">
                  Calculate usage <ArrowRight size={18} />
                </Link>
                <Link href="/products" className="w-full rounded-lg border border-slate-500 px-5 py-3 text-center text-white hover:bg-slate-800 sm:w-auto">Compare adhesives</Link>
              </div>
              <p className="mt-4 text-sm text-slate-400">Both tools are free. No account required.</p>
            </div>
            <BondDiagram />
          </div>
        </section>
        <section className="mx-auto max-w-7xl px-6 py-12 sm:px-10">
          <h2 className="mb-6 text-3xl font-semibold tracking-tight">What are you working on?</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {tools.map(({ icon: Icon, href, title, text }) => (
              <Link href={href} key={href} className="group rounded-xl border border-slate-700 bg-[#111B2E] p-6 transition hover:border-blue-400">
                <div className="flex justify-between text-blue-400"><Icon size={26} /><ArrowUpRight className="text-slate-500 group-hover:text-blue-300" /></div>
                <h3 className="mb-2 mt-6 text-xl font-semibold">{title}</h3>
                <p className="leading-7 text-slate-400">{text}</p>
              </Link>
            ))}
          </div>
          <p className="mt-6 text-slate-300">Already have a process in mind? <Link href="/tool" className="text-blue-300 hover:underline">Start a detailed specification →</Link></p>
        </section>
        <section className="mx-auto max-w-7xl px-6 pb-16 sm:px-10">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-3xl font-semibold tracking-tight">Field guides</h2>
            <Link href="/guides" className="inline-flex min-h-11 items-center text-blue-300 hover:underline">Search guides →</Link>
          </div>
          {guides.map(g => (
            <Link href={`/guides/${g.slug}`} key={g.slug} className="flex items-center justify-between gap-5 border-t border-slate-700 py-5 text-lg hover:text-blue-300">
              {g.title}<ArrowRight size={18} className="shrink-0 text-blue-400" />
            </Link>
          ))}
        </section>
      </main>
      <Footer />
    </>
  );
}
