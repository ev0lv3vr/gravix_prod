import { Footer } from '@/components/layout/Footer';
import { SearchGuides } from './SearchGuides';

export const metadata = {
  title: 'Adhesive engineering field guides',
  description: 'Search practical guides to adhesive consumption, qualification trials and bond failure investigations.',
};

export default function Guides() {
  return (
    <>
      <main className="mx-auto min-h-[65vh] max-w-4xl px-6 py-12">
        <h1 className="text-4xl font-bold tracking-tight">Adhesive field guides</h1>
        <SearchGuides />
      </main>
      <Footer />
    </>
  );
}
