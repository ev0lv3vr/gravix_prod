'use client';

import { Footer } from '@/components/layout/Footer';

export default function AboutPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#0A1628]">

      <div className="container mx-auto px-6 py-20 max-w-3xl">
        <h1 className="text-3xl font-bold text-white mb-8">About Gravix</h1>
        <div className="prose prose-invert prose-sm max-w-none space-y-6">
          <p className="text-[#94A3B8] leading-relaxed text-base">
            Gravix helps engineers compare published adhesive data, plan controlled trials and estimate production use.
            Use the free tools without an account. AI-assisted analyses can suggest hypotheses to test on your own parts.
          </p>

          <h2 className="text-xl font-semibold text-white mt-8">What We Offer</h2>
          <ul className="space-y-3 text-[#94A3B8]">
            <li className="flex items-start gap-2">
              <span className="text-accent-500 mt-1">•</span>
              <span><strong className="text-white">Spec Engine</strong> — Explore candidate specifications for your materials and process</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-accent-500 mt-1">•</span>
              <span><strong className="text-white">Failure Analysis</strong> — Investigate possible causes and corrective actions</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-accent-500 mt-1">•</span>
              <span><strong className="text-white">Case Library</strong> — Explore published bonding cases and reported outcomes</span>
            </li>
          </ul>

          <h2 className="text-xl font-semibold text-white mt-8">How we compare products</h2>
          <p className="leading-relaxed text-slate-300">
            We list published test conditions and link directly to manufacturer data sheets.
            Gravix and Glue Masters share ownership. Glue Masters can earn revenue when you
            follow a supply link and purchase products. Supplier links do not affect the comparison order.
          </p>

          <div className="mt-12 pt-8 border-t border-[#1F2937]">
            <p className="text-[#94A3B8] leading-relaxed">
              Questions? Reach out at{' '}
              <a href="mailto:hello@gravix.com" className="text-accent-500 hover:underline">hello@gravix.com</a>
            </p>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
}
