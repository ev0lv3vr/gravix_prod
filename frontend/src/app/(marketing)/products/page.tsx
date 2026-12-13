import { Footer } from '@/components/layout/Footer';
import { Conditions } from '@/components/products/Evidence';
import { Explorer } from './Explorer';

export const metadata = {
  title: 'Compare cyanoacrylates by substrate and viscosity',
  description: 'Explore substrate coverage, fixture time and viscosity from Henkel LOCTITE 401, 406 and 480 technical data sheets.',
};

export default function Products() {
  return (
    <>
      <main className="mx-auto max-w-6xl px-5 py-12">
        <h1 className="text-4xl font-bold tracking-tight">Compare cyanoacrylates</h1>
        <p className="mt-4 max-w-3xl text-lg leading-8 text-slate-300">
          Choose materials to find candidates for testing. This initial selection covers three Henkel data sheets. Results appear in product number order.
        </p>
        <Conditions />
        <Explorer />
      </main>
      <Footer />
    </>
  );
}
