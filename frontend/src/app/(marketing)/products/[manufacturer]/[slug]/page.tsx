import Link from 'next/link';
import { notFound } from 'next/navigation';
import { products } from '@/lib/catalog';
import { Conditions, Evidence } from '@/components/products/Evidence';
import { Footer } from '@/components/layout/Footer';

type Props = { params: { manufacturer: string; slug: string } };
export const generateStaticParams = () => products.map(p => ({ manufacturer: 'henkel', slug: `loctite-${p.code}` }));

function findProduct({ params }: Props) {
  return products.find(p => params.manufacturer === 'henkel' && params.slug === `loctite-${p.code}`) ?? notFound();
}

export function generateMetadata(props: Props) {
  return { title: `Henkel LOCTITE ${findProduct(props).code} fixture time and viscosity` };
}

export default function ProductPage(props: Props) {
  const product = findProduct(props);
  return (
    <>
      <main className="mx-auto max-w-2xl px-6 py-12">
        <Link href="/products" className="text-blue-300 hover:underline">← Compare adhesives</Link>
        <h1 className="my-6 text-4xl font-bold">Henkel LOCTITE {product.code}</h1>
        <Evidence product={product} />
        <Conditions />
      </main>
      <Footer />
    </>
  );
}
