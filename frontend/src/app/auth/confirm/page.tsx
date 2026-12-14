import { ConfirmEmail } from './ConfirmEmail';

export const metadata = {
  title: 'Confirm your email',
  robots: { index: false, follow: false },
  referrer: 'no-referrer' as const,
};

export default function Confirmation() {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-brand-900 px-4 py-8">
      <section className="w-full max-w-md space-y-5 rounded-2xl border border-slate-800 bg-brand-800 p-5 text-slate-300 sm:p-8">
        <p className="font-mono font-bold tracking-widest text-white">GRAVIX</p>
        <ConfirmEmail />
      </section>
    </main>
  );
}
