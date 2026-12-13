const test = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');

// Compile the same dependency-free TS modules consumed by Next, including on Node 20.
function loadModule(name, dependencies = {}) {
  const code = fs.readFileSync(path.join(__dirname, '../src/lib', name + '.ts'), 'utf8');
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, key => dependencies[key]);
  return exports;
}
const { estimate, example, supplierLinks, trialCalendar } = loadModule('production');
const { shortlist, products, productPath, dataSheet } = loadModule('catalog');
const { fetchPlanPricing } = loadModule('pricing', { './env': { API_URL: 'http://localhost' } });

test('sample run separates usage from purchases', () => {
  const r = estimate(example);
  assert.equal(r.run, 36);
  assert.equal(r.order, 30);
  assert.equal(r.caseCount, 1);
  assert.equal(r.perBond, 0.09198);
  assert.equal(r.runCost, 36 * 45.99);
  assert.equal(r.orderCost, 30 * 45.99);
});

test('multiple bonds, fractional trial bottles and sufficient inventory', () => {
  const r = estimate({ ...example, used: '0.5', bonds: '2', stock: '5' });
  assert.equal(r.order, 0);
  assert.equal(r.caseCount, 0);
  assert.equal(r.run, 4.5);
  assert.equal(r.perBond, 45.99 / 8000);
});

test('rounds up only after subtracting available stock', () => {
  assert.equal(estimate({ ...example, stock: '5.99' }).caseCount, 2);
  assert.equal(estimate({ ...example, used: '0.1', parts: '1', target: '3', stock: '0.3' }).order, 0);
});

test('no estimates for empty, negative, fractional-count or invalid trials', () => {
  for (const patch of [{used: ''}, {parts: '0'}, {bonds: '1.5'}, {stock: '-1'}, {target: '1e9'}, {price: 'NaN'}]) {
    assert.equal(estimate({ ...example, ...patch }), null);
  }
});

test('shortlist requires both materials and never generalizes from other rubbers', () => {
  assert.equal(shortlist('EPDM', 'Aluminum').length, 0);
  assert.equal(shortlist('Aluminum', 'EPDM').length, 0);
  assert.equal(shortlist('Aluminum', 'ABS').length, 3);
  assert.deepEqual(shortlist('Oak', 'Steel').map(p => p.code), ['401']);
  assert.equal(new Set(products.map(p => productPath(p.code))).size, products.length);
  for (const p of products) assert.ok(dataSheet(p.code).endsWith(p.code + '-en_GL.pdf'));
});

test('supplier routes contain only fixed referral parameters', () => {
  assert.equal(supplierLinks.length, 3);
  for (const { href } of supplierLinks) {
    const url = new URL(href);
    assert.equal(url.origin, 'https://gluemasters.com');
    assert.deepEqual([...url.searchParams.keys()], ['utm_source','utm_medium','utm_campaign','utm_content']);
    assert.equal(url.searchParams.get('utm_source'), 'gravix');
  }
});

test('calendar uses local wall time and has no contact or invite', () => {
  const calendar = trialCalendar('2027-02-10', new Date('2027-01-01T00:00:00Z'), 'test');
  assert.ok(calendar.includes('DTSTART:20270210T090000\r\n'));
  assert.ok(calendar.endsWith('END:VCALENDAR\r\n'));
  assert.doesNotMatch(calendar, /ATTENDEE|mailto|ORGANIZER/i);
});

test('checkout requires a Stripe-backed amount and matching explicit ID', async t => {
  const data = { currency: 'usd', source: 'default', plans: {
    pro: { monthly: 79 }, quality: { monthly: 199.49, price_id: 'price_quality' },
  } };
  t.mock.method(globalThis, 'fetch', async () => Response.json(data));
  assert.deepEqual(await fetchPlanPricing(), {});
  data.source = 'stripe';
  assert.deepEqual(await fetchPlanPricing(), { quality: data.plans.quality });
  data.currency = 'eur';
  assert.deepEqual(await fetchPlanPricing(), {});
});
