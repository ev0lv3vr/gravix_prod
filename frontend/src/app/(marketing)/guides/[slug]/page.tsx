import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Footer } from '@/components/layout/Footer';
import { guides } from '@/lib/guides';
import { dataSheet } from '@/lib/catalog';

type Props = { params: { slug: string } };
export const generateStaticParams = () => guides.map(({ slug }) => ({ slug }));
const guide = ({ params }: Props) => guides.find(g => g.slug === params.slug) ?? notFound();

export function generateMetadata(props: Props) {
  const { title, intro } = guide(props);
  return { title, description: intro };
}

export default function FieldGuide(props: Props) {
  const g = guide(props);
  return (
    <>
      <main className="mx-auto max-w-3xl px-6 py-12">
        <Link href="/guides" className="text-blue-300 hover:underline">← Field guides</Link>
        <h1 className="my-5 text-4xl font-bold tracking-tight">{g.title}</h1>
        <p className="text-xl leading-8 text-slate-300">{g.intro}</p>
        {g.sections.map(([title, body], i) => (
          <section key={title} className="my-8">
            <h2 className="mb-2 text-2xl font-semibold"><span className="font-mono text-blue-400">0{i+1} </span>{title}</h2>
            <p className="text-lg leading-8 text-slate-300">{body}</p>
          </section>
        ))}
        {g.slug !== 'adhesive-consumption' && (
          <p className="mb-8 text-slate-400">Fixture test reference — <a href={dataSheet('401')} className="text-blue-300 underline">Henkel LOCTITE 401 TDS, page 1 (PDF)</a>. This sheet does not establish EPDM performance.</p>
        )}
        <Link href={g.href} className="inline-block rounded-lg bg-blue-600 px-5 py-3 font-semibold hover:bg-blue-500">{g.action} →</Link>
      </main>
      <Footer />
    </>
  );
}
