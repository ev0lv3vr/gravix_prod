export const fields = {
  parts: 'Accepted parts in trial',
  bonds: 'Bonds per accepted part',
  used: 'Bottles consumed in trial',
  target: 'Planned good parts',
  stock: 'Usable bottles on hand',
  price: 'Cost per bottle (USD)',
};
export type Inputs = Record<keyof typeof fields, string>;
export const example: Inputs = { parts: '2000', bonds: '1', used: '4', target: '18000', stock: '6', price: '45.99' };

export function estimate(inputs: Inputs) {
  const { parts, bonds, used, target, stock, price } = inputs;
  const count = (s: string) => /^\d+$/.test(s) && +s > 0 && +s <= 1e9;
  const decimal = (s: string) => /^\d+(\.\d{1,6})?$/.test(s) && +s <= 1e9;
  if (![parts, bonds, target].every(count) || ![used, stock, price].every(decimal) || +used <= 0) return null;
  const run = (+used * +target) / +parts;
  // Fixed-point math prevents a tiny floating-point remainder from adding
  // a whole bottle when trial usage and available inventory match exactly.
  const micros = (s: string) => {
    const [whole, fraction = ''] = s.split('.');
    return BigInt(whole + fraction.padEnd(6, '0'));
  };
  const net = micros(used) * BigInt(target) - micros(stock) * BigInt(parts);
  const divisor = BigInt(parts) * 1_000_000n;
  const order = net <= 0n ? 0 : Number((net + divisor - 1n) / divisor);
  if (!Number.isSafeInteger(order) || run * +price > Number.MAX_SAFE_INTEGER / 100) return null;
  return {
    run, order, caseCount: Math.ceil(order / 30),
    perBond: (+used * +price) / (+parts * +bonds),
    runCost: run * +price, orderCost: order * +price,
  };
}

export const supplierLinks = [
  ['Request a production trial', 'pages/request-a-production-trial', 'trial'],
  ['Shop individual bottles', 'collections/16-ounce-bottle-variable-viscosity', 'bottles'],
  ['Request a case quote', 'pages/order-cases', 'cases'],
].map(([label, path, action]) => ({
  label, href: `https://gluemasters.com/${path}?utm_source=gravix&utm_medium=referral&utm_campaign=production_planning&utm_content=${action}`,
}));

// Floating local time keeps the reminder at 9 am in the importing calendar.
export function trialCalendar(date: string, now: Date, uid: string) {
  const day = date.replace(/-/g, '');
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gravix//Trial review//EN',
    'BEGIN:VEVENT', `UID:${uid}@gravix.com`, `DTSTAMP:${stamp}`,
    `DTSTART:${day}T090000`, `DTEND:${day}T091500`,
    'SUMMARY:Review adhesive trial results',
    'DESCRIPTION:Compare results with your written acceptance criteria.',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', 'DESCRIPTION:Review trial',
    'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}
