'use client';

import { useState } from 'react';
import { useFormReady } from '@/hooks/useFormReady';
import { Download } from 'lucide-react';
import { fields, example, estimate, trialCalendar, type Inputs } from '@/lib/production';

const keys = Object.keys(fields) as (keyof Inputs)[];
const amount = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 6 });
const usd = (n: number, precision = 2) => n.toLocaleString('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: precision,
});

function download(name: string, type: string, content: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function Worksheet() {
  const ready = useFormReady();
  const [values, setValues] = useState(example);
  const [date, setDate] = useState('');
  const result = estimate(values);
  const isExample = keys.every(key => values[key] === example[key]);
  const rows = result ? [
    ['Adhesive cost per accepted bond', usd(result.perBond, 8)],
    ['Bottles consumed by run', amount(result.run)],
    ['Whole bottles to order', amount(result.order)],
    ['Adhesive cost of run', usd(result.runCost)],
    ['Purchase at entered bottle price', usd(result.orderCost)],
    ['Full cases if buying 30 per case', amount(result.caseCount)],
  ] : [];

  function saveSheet() {
    const lines = [
      'GRAVIX  /  Adhesive trial worksheet', isExample ? 'Illustrative example only' : 'User-entered estimate',
      ...keys.map(key => fields[key] + '   ' + values[key]), '',
      ...rows.map(row => row.join('   ')),
      '', 'Assumes equivalent runs, one grade and bottle size. Excludes tax and freight.',
      'For case purchases recalculate price and confirm pack size with supplier.',
      '', 'Trial record  /  Complete before release',
      'Project, date and operator __________________________________',
      'Product, lot, expiry and data sheet revision _________________',
      'Substrates, finish and preparation ___________________________',
      'Dispensing method, gap, cure time and environment ____________',
      'Control, sample size and test method _________________________',
      'Acceptance criteria and service conditions ___________________',
      'Individual results and failure locations _____________________',
      'Disposition, reviewer and next check _________________________',
      'This estimate does not qualify a product or authorize production.',
    ];
    download('gravix-trial.txt', 'text/plain;charset=utf-8', lines.join('\n'));
  }

  return (
    <div className="my-9 grid items-start gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">Trial inputs</h2>
          <button disabled={!ready} type="button" onClick={() => setValues(example)} className="min-h-11 text-sm text-blue-300 hover:underline">Reset example</button>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {keys.map(key => (
            <label key={key} className="text-sm text-slate-300">
              {fields[key]}
              <input disabled={!ready} className="mt-2 block w-full rounded-lg border border-slate-600 bg-slate-900 px-4 py-3 font-mono text-base text-white focus:border-blue-400"
                type="text" inputMode={['parts', 'bonds', 'target'].includes(key) ? 'numeric' : 'decimal'}
                value={values[key]} onChange={e => setValues({ ...values, [key]: e.target.value })} />
            </label>
          ))}
        </div>
        <p className="text-sm leading-6 text-slate-400">The starting values illustrate one trial. Replace them with your measurements and price. Fractional bottles are allowed. Run cost includes stock used. Purchases exclude tax and freight.</p>
        <form className="rounded-xl border border-slate-700 p-5" onSubmit={e => {
          e.preventDefault();
          download('gravix-review.ics', 'text/calendar;charset=utf-8', trialCalendar(date, new Date(), crypto.randomUUID()));
        }}>
          <label className="block font-medium">Optional trial review date
            <input disabled={!ready} type="date" required className="mt-2 block rounded border border-slate-600 bg-slate-900 p-2 text-white [color-scheme:dark]"
              value={date} onChange={e => setDate(e.target.value)} />
          </label>
          <button disabled={!ready} className="my-2 min-h-11 text-blue-300 hover:underline">Download calendar reminder</button>
          <p className="text-sm text-slate-400">Import the file to schedule a 9 am local review. No email is sent.</p>
        </form>
      </div>
      <div className="rounded-xl border border-blue-400/40 bg-[#111F36] p-6 sm:p-8">
        <h2 className="mb-5 font-mono text-xs uppercase tracking-widest text-sky-300">{isExample ? 'Example estimate' : 'Run estimate'}</h2>
        <div aria-live="polite">
          {result ? (
            <dl>{rows.map(([label, value], i) => (
              <div key={label} className={i ? 'flex flex-wrap justify-between gap-2 border-t border-slate-700 py-4' : 'flex flex-col-reverse pb-6'}>
                <dt className="text-slate-300">{label}</dt>
                <dd className={`break-all font-mono ${i ? 'text-lg' : 'mb-2 text-3xl font-bold text-blue-300 sm:text-4xl'}`}>{value}</dd>
              </div>
            ))}</dl>
          ) : <p role="alert">Enter positive whole counts for parts and bonds, positive usage and nonnegative stock and cost. Use up to six decimal places and smaller batches for large values.</p>}
        </div>
        <p className="mt-2 text-sm leading-6 text-slate-400">The case count assumes 30 bottles of a single grade and rounds up separately. Confirm case pricing and pack size before ordering.</p>
        <button disabled={!ready || !result} onClick={saveSheet} className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-3 font-semibold hover:bg-blue-500 disabled:opacity-50">
          <Download size={18} /> Download trial worksheet
        </button>
        <a href="#supply" className="mt-4 flex min-h-11 items-center justify-center text-center text-sm text-blue-200 hover:underline">
          See trial, bottle and case options ↓
        </a>
      </div>
    </div>
  );
}
