import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test, expect, type Page } from '@playwright/test';

// Drive the same Supabase client as a browser sign-in. All provider requests
// are intercepted. No account, message, analysis or payment leaves the test.
async function services(page: Page, plan: 'free' | 'pro' | 'team' = 'free') {
  const calls = {
    specs: [] as Record<string, unknown>[], failures: [] as Record<string, unknown>[],
    feedback: [] as Record<string, unknown>[], checkout: [] as Record<string, unknown>[],
    uploads: 0, pdf: 0, confidence: 0.7 as number | null, magicLink: '', challenge: '', quota: false, throttle: false, quoted: true,
  };
  const user = { id: 'fixture', role: 'authenticated', aud: 'authenticated',
    email: 'engineer@example.invalid', app_metadata: {}, user_metadata: {}, plan };
  const token = 'fixture-access-token';
  const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'Retry-After' };
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.hostname === 'checkout.stripe.com') {
      return route.fulfill({ contentType: 'text/html', body: 'Simulated hosted checkout' });
    }
    if (request.resourceType() !== 'fetch' && request.resourceType() !== 'xhr') return route.continue();
    if (path === '/auth/v1/token') return route.fulfill({ headers, json: {
      user, access_token: token, refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: 3600,
    } });
    if (path === '/auth/v1/otp') {
      calls.challenge = request.postDataJSON().code_challenge;
      calls.magicLink = url.searchParams.get('redirect_to') || '';
      return route.fulfill({ headers, json: {} });
    }
    if (path === '/api/pricing/plans') return route.fulfill({ headers, json: {
      source: 'stripe', currency: 'usd', plans: {
        pro: { monthly: 79, price_id: calls.quoted ? 'price_pro_test' : undefined },
      },
    } });
    if (path === '/users/me') return route.fulfill({ headers, json: user });
    if (path === '/users/me/usage') return route.fulfill({ headers, json: {
      plan, analyses_used: 0, analyses_limit: 5, specs_used: calls.quota ? 5 : 1, specs_limit: 5,
    } });
    if (path === '/v1/investigations/report-1/report') {
      if (request.headers().authorization !== 'Bearer ' + token) return route.fulfill({ status: 401, headers });
      calls.pdf++;
      return route.fulfill({ headers, contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' });
    }
    if (path === '/analyze/report-1' || path === '/specify/report-1') {
      return route.fulfill({ headers, json: {
        id: 'report-1', substrate_a: 'Steel', substrate_b: 'ABS', status: 'completed',
        confidence_score: 0.72, knowledge_evidence_count: 12,
      } });
    }
    if (!['/specify', '/analyze', '/analyze/upload-photo', '/v1/feedback', '/billing/checkout'].includes(path)
      && !path.startsWith('/reports/')) return route.fulfill({ headers, json: [] });
    if (request.headers().authorization !== 'Bearer ' + token) {
      return route.fulfill({ headers, status: 401, json: { detail: 'Sign in required' } });
    }
    if (path.startsWith('/reports/')) {
      calls.pdf++;
      return route.fulfill({ headers, contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' });
    }
    if (path === '/analyze/upload-photo') {
      calls.uploads++;
      return route.fulfill({ headers, json: { url: 'https://example.invalid/' + calls.uploads + '.png' } });
    }
    const body = request.postDataJSON();
    if (path === '/billing/checkout') {
      calls.checkout.push(body);
      return route.fulfill({ headers, json: { checkout_url: 'https://checkout.stripe.com/c/pay/fixture' } });
    }
    if (path === '/v1/feedback') {
      calls.feedback.push(body);
      return route.fulfill({ headers, json: { cases_improved: 1, id: 'fb' } });
    }
    (path === '/specify' ? calls.specs : calls.failures).push(body);
    if (calls.throttle) return route.fulfill({ status: 429, headers: { ...headers, 'Retry-After': '4' },
      json: { detail: 'Rate limit exceeded' } });
    return route.fulfill({ headers, json: {
      id: 'report-1', confidence_score: calls.confidence, knowledge_evidence_count: 12,
      recommended_spec: { title: 'Fixture epoxy', chemistry: 'Epoxy' },
      root_causes: [{ cause: 'Fixture surface contamination', confidence: 0.7, explanation: 'Inspect the surface' }],
    } });
  });
  return calls;
}

async function fill(page: Page, kind: 'spec' | 'failure') {
  if (kind === 'failure') await page.getByTestId('failure-description').fill('The steel insert fell off after curing overnight.');
  // No Tab, dropdown selection, or mouse click between these fields.
  await page.getByTestId(kind + '-substrate-a').fill('Steel');
  await page.getByTestId(kind + '-substrate-b').fill('ABS');
  await page.getByTestId(kind + '-submit').click();
}

async function signIn(page: Page) {
  await page.getByTestId('auth-email').fill('engineer@example.invalid');
  await page.getByTestId('auth-password').fill('Fixture1234');
  await page.getByTestId('auth-signin-submit').click();
  await expect(page.getByTestId('auth-modal')).toBeHidden();
}

for (const kind of ['spec', 'failure'] as const) {
  const path = kind === 'spec' ? '/tool' : '/failure';
  test(kind + ' keeps both materials across dismissal and never submits a cancelled request', async ({ page }) => {
    const calls = await services(page);
    await page.setViewportSize({ width: 375, height: 600 });
    await page.goto(path);
    await fill(page, kind);
    const modal = page.getByRole('dialog', { name: 'Sign in to Gravix' });
    await expect(modal).toBeVisible();
    const box = await modal.boundingBox();
    expect(box!.height).toBeLessThanOrEqual(600);
    await page.getByTestId('auth-modal-close').click();
    await expect(page.getByTestId(kind + '-substrate-a')).toHaveValue('Steel');
    await expect(page.getByTestId(kind + '-substrate-b')).toHaveValue('ABS');
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await signIn(page);
    await expect(page.getByText(/remaining this month/)).toBeVisible();
    expect(calls.specs.length + calls.failures.length).toBe(0);
  });
}

for (const kind of ['spec', 'failure'] as const) {
  test(kind + ' saved report keeps download and history navigation on screen', async ({ page }) => {
    const calls = await services(page, 'pro');
    await page.goto('/failure');
    await page.getByTestId('nav-sign-in').click();
    await signIn(page);
    await page.goto('/history/' + kind + '/report-1');
    await expect(page.getByText('Steel → ABS')).toBeVisible();
    if (kind === 'failure') await expect(page.getByText('Empirically Validated (12)')).toBeVisible();
    const pdf = page.getByRole('button', { name: 'Download PDF' });
    const back = page.getByRole('link', { name: 'Back to history' });
    await expect(pdf).toBeEnabled();
    await expect(back).toHaveAttribute('href', '/history');
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 700 });
      for (const action of [pdf, back]) await expect(action).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    await page.getByTestId('feedback-helpful').click();
    await page.getByRole('button', { name: 'Submit Feedback' }).click();
    await expect(page.getByTestId('feedback-success')).toBeVisible();
    expect(calls.feedback).toMatchObject([{ [kind === 'spec' ? 'spec_id' : 'analysis_id']: 'report-1', was_helpful: true }]);
  });

  test(kind + ' keeps feedback and PDF actions reachable on phones', async ({ page }) => {
    const calls = await services(page, 'pro');
    calls.confidence = kind === 'spec' ? 0 : null;
    await page.setViewportSize({ width: kind === 'spec' ? 390 : 320, height: 700 });
    await page.goto(kind === 'spec' ? '/tool' : '/failure');
    await fill(page, kind);
    await signIn(page);
    const pdf = page.getByRole('button', { name: 'Export PDF' });
    await expect(pdf).toBeEnabled();
    const badge = page.getByTestId('analysis-results').getByTestId('confidence-badge');
    if (kind === 'spec') await expect(badge).toContainText('0%');
    else await expect(badge).toHaveCount(0);
    const download = page.waitForEvent('download');
    await pdf.click();
    await download;
    await page.getByTestId('feedback-helpful').click();
    const submit = page.getByRole('button', { name: 'Submit Feedback' });
    await submit.click();
    await expect(page.getByTestId('feedback-success')).toContainText('Your feedback was saved');
    if (kind === 'failure') {
      await expect(page.getByRole('link', { name: /Create 8D Investigation/ })).toBeVisible();
    } else {
      await expect(page.getByRole('heading', { name: 'Rationale' })).toHaveCount(0);
    }
    expect(calls.pdf).toBe(1);
    expect(calls.feedback).toHaveLength(1);
    expect(calls.feedback[0][kind === 'spec' ? 'spec_id' : 'analysis_id']).toBe('report-1');
    for (const width of [320, 390, 768, 1024]) {
      await page.setViewportSize({ width, height: 700 });
      await expect.poll(() => page.getByTestId('analysis-results').evaluate(panel => {
        const bounds = panel.getBoundingClientRect();
        const actions = Array.from(panel.querySelectorAll('a, button'));
        return panel.scrollWidth <= panel.clientWidth && actions.every(el => {
          const rect = el.getBoundingClientRect();
          return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1;
        });
      })).toBe(true);
    }
  });
}

for (const path of ['/history', '/investigations', '/history/failure/report-1']) {
  test('private link keeps its destination across sign-in at ' + path, async ({ page }) => {
    const calls = await services(page, 'team');
    await page.setViewportSize({ width: 320, height: 660 });
    await page.goto(path);
    await expect(page.getByTestId('auth-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Sign in to continue' }).click();
    await signIn(page);
    if (path === '/history') await expect(page.getByRole('heading', { name: 'Analysis History' })).toBeVisible();
    else if (path === '/investigations') await expect(page.getByText('No investigations found')).toBeVisible();
    else await expect(page.getByText('Empirically Validated (12)')).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(path);
    expect(calls.pdf).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
}

test('PDF preview and download use the signed-in session and one report', async ({ page }) => {
  const calls = await services(page, 'team');
  await page.setViewportSize({ width: 320, height: 660 });
  await page.goto('/investigations/report-1/report?template=ford_global_8d');
  await expect(page.getByTestId('auth-modal')).toBeVisible();
  expect(calls.pdf).toBe(0);
  await signIn(page);
  await expect(page.getByTitle('8D Report')).toHaveAttribute('src', /^blob:/);
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  expect(calls.pdf).toBe(1);
});

test('mobile navigation closes on Escape and releases scroll after rotation', async ({ page }) => {
  await services(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/tool');
  const menu = page.getByTestId('nav-mobile-toggle');
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await menu.click();
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('');
});

test('sign-in email returns to the selected report without forwarding unrelated query data', async ({ page }) => {
  const calls = await services(page);
  const destination = '/investigations/report-1/report?template=ford_global_8d';
  await page.goto(destination + '&source=private');
  await page.getByTestId('auth-email').fill('engineer@example.invalid');
  await page.getByRole('button', { name: /Send magic link/ }).click();
  await expect(page.getByText('Check your inbox')).toBeVisible();
  expect(new URL(calls.magicLink).searchParams.get('next')).toBe(destination);
  expect(calls.pdf).toBe(0);
});

test('spec resumes once after a reload, signs in, downloads PDF and submits feedback', async ({ page }) => {
  const calls = await services(page, 'pro');
  await page.goto('/tool');
  await fill(page, 'spec');
  await expect(page.getByTestId('auth-modal')).toBeVisible();
  await page.reload();
  await signIn(page);
  await expect(page.getByText('Fixture epoxy', { exact: true })).toBeVisible();
  await expect(page.getByTestId('spec-substrate-a')).toHaveValue('Steel');
  await expect(page.getByText(/Empirically Validated \(12\)/)).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PDF' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  expect(calls.pdf).toBe(1);
  await page.getByTestId('feedback-helpful').click();
  await page.getByRole('button', { name: 'Submit Feedback' }).click();
  await expect(page.getByTestId('feedback-success')).toBeVisible();
  expect(calls.feedback).toMatchObject([{ spec_id: 'report-1', was_helpful: true }]);
  expect(calls.specs).toMatchObject([{ substrate_a: 'Steel', substrate_b: 'ABS' }]);
});

test('failure diagnosis accepts two attachments only after paid sign-in', async ({ page }) => {
  const calls = await services(page, 'pro');
  await page.goto('/failure');
  await page.getByTestId('nav-sign-in').click();
  await signIn(page);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4SsAAAAASUVORK5CYII=', 'base64');
  await page.getByTestId('failure-photo-upload').setInputFiles(['a.png', 'b.png'].map(name => ({
    name, mimeType: 'image/png', buffer: png,
  })));
  expect(calls.uploads).toBe(0);
  await fill(page, 'failure');
  await expect(page.getByText('Primary root cause')).toBeVisible();
  expect(calls.uploads).toBe(2);
  expect(calls.failures).toMatchObject([{ substrate_a: 'Steel', substrate_b: 'ABS',
    defect_photos: ['https://example.invalid/1.png', 'https://example.invalid/2.png'] }]);
});

test('temporary 429 shows a retry delay and keeps the inputs editable', async ({ page }) => {
  const calls = await services(page);
  calls.throttle = true;
  await page.goto('/tool');
  await fill(page, 'spec');
  await signIn(page);
  await expect(page.getByRole('alert').filter({ hasText: /Rate limit reached/ })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const retry = page.getByTestId('spec-submit');
  await expect(retry).toBeDisabled();
  await expect(retry).toHaveText(/Try again in/);
  calls.throttle = false;
  await expect(retry).toBeEnabled({ timeout: 7000 });
  expect(calls.specs).toHaveLength(1);
  await retry.click();
  await expect(page.getByText('Fixture epoxy', { exact: true })).toBeVisible();
  expect(calls.specs).toHaveLength(2);
});

test('an exhausted specification quota is independent of failure analysis usage', async ({ page }) => {
  const calls = await services(page);
  calls.quota = true;
  await page.goto('/tool');
  await fill(page, 'spec');
  await signIn(page);
  await expect(page.getByRole('dialog', { name: /Monthly specification limit/ })).toBeVisible();
  expect(calls.specs).toHaveLength(0);
});

// The Next callback exchanges a code on the server, outside Playwright's
// browser routes. Run a loopback-only provider for this part of the flow.
async function codeProvider(expectedChallenge: string) {
  const user = { id: 'fixture', email: 'engineer@example.invalid', aud: 'authenticated',
    role: 'authenticated', app_metadata: {}, user_metadata: {} };
  let exchanges = 0;
  const provider = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/auth/v1/user') return res.end(JSON.stringify(user));
    if (req.url === '/auth/v1/token?grant_type=pkce' && req.method === 'POST' && !exchanges) {
      let body = '';
      for await (const chunk of req) body += chunk;
      const { auth_code, code_verifier } = JSON.parse(body);
      const challenge = createHash('sha256').update(code_verifier || '').digest('base64url');
      if (auth_code === 'single-use-code' && challenge === expectedChallenge) {
        exchanges++;
        return res.end(JSON.stringify({ user, access_token: 'fixture-access-token',
          token_type: 'bearer', expires_in: 3600, refresh_token: 'fixture-refresh' }));
      }
    }
    res.writeHead(400).end('{}');
  });
  provider.listen(3200, '127.0.0.1');
  await once(provider, 'listening');
  return { provider, exchanges: () => exchanges };
}

test.describe('magic link', () => {
  test.describe.configure({ mode: 'serial', timeout: 60_000 });

  test('a link opened in another browser can restart sign-in and return to saved work', async ({ page }) => {
    const calls = await services(page, 'pro');
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/auth/callback?next=%2Fhistory&code=old-fixture-code');
    await expect(page.getByText(/couldn’t find the original request/)).toBeVisible();
    expect(new URL(page.url()).searchParams.get('next')).toBe('/history');
    expect(page.url()).not.toContain('old-fixture-code');
    expect(calls.magicLink).toBe('');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.getByLabel('Email address').fill('engineer@example.invalid');
    await page.getByRole('button', { name: 'Send new link' }).click();
    await expect(page.getByText('Check your inbox')).toBeVisible();
    const callback = new URL(calls.magicLink);
    expect(callback.searchParams.get('next')).toBe('/history');
    expect(calls.challenge).toBeTruthy();
    const { provider, exchanges } = await codeProvider(calls.challenge);
    try {
      callback.searchParams.set('code', 'single-use-code');
      await page.goto(callback.href);
      await expect(page.getByRole('heading', { name: 'Analysis History' })).toBeVisible();
      expect(exchanges()).toBe(1);
    } finally {
      provider.close();
      provider.closeAllConnections();
    }
  });

  test('an expired link never forwards unrelated parameters or an external return URL', async ({ page }) => {
    const calls = await services(page);
    await page.goto('/auth/callback?next=https%3A%2F%2Fexample.invalid&error_description=fixture-detail');
    await expect(page.getByText(/expired or already been used/)).toBeVisible();
    expect(new URL(page.url()).search).toBe('');
    await page.getByLabel('Email address').fill('engineer@example.invalid');
    await page.getByRole('button', { name: 'Send new link' }).click();
    await expect(page.getByText('Check your inbox')).toBeVisible();
    expect(calls.magicLink).toBe(new URL('/auth/callback', page.url()).href);
  });

  test('recovery keeps a password reset separate from sign-in', async ({ page }) => {
    const calls = await services(page);
    await page.goto('/auth/callback?next=/auth/reset');
    await expect(page.getByRole('button', { name: 'Send reset link' })).toBeVisible();
    await page.getByLabel('Email address').fill('engineer@example.invalid');
    const request = page.waitForRequest(r => r.method() === 'POST' && new URL(r.url()).pathname === '/auth/v1/recover');
    await page.getByRole('button', { name: 'Send reset link' }).click();
    expect(new URL((await request).url()).searchParams.get('redirect_to')).toBe(
      new URL('/auth/callback?next=/auth/reset', page.url()).href);
    expect(calls.magicLink).toBe('');
  });

  for (const separateTab of [false, true]) {
    test('resumes once in the original tab when opened in ' + (separateTab ? 'a new tab' : 'the same tab'), async ({ page }) => {
      const calls = await services(page);
      await page.goto('/failure');
      await fill(page, 'failure');
      await page.getByTestId('auth-email').fill('engineer@example.invalid');
      await page.getByRole('button', { name: /Send magic link/ }).click();
      await expect(page.getByText('Check your inbox')).toBeVisible();
      const callback = new URL(calls.magicLink);
      expect(callback.origin).toBe(new URL(page.url()).origin);
      expect(callback.searchParams.get('next')).toBe('/failure');
      expect(calls.failures).toHaveLength(0);
      expect(calls.challenge).toBeTruthy();
      callback.searchParams.set('code', 'single-use-code');

      const { provider, exchanges } = await codeProvider(calls.challenge);
      try {
        const target = separateTab ? await page.context().newPage() : page;
        const other = separateTab ? await services(target) : undefined;
        await target.goto(callback.href);
        await expect(target).toHaveURL(/\/failure$/);
        expect(exchanges()).toBe(1);
        await page.bringToFront();
        await expect.poll(() => calls.failures.length).toBe(1);
        expect(calls.failures).toMatchObject([{ substrate_a: 'Steel', substrate_b: 'ABS' }]);
        await expect(page.getByTestId('auth-modal')).toBeHidden();
        await page.reload({ waitUntil: 'networkidle' });
        expect(calls.failures).toHaveLength(1);
        expect(other?.failures ?? []).toHaveLength(0);
      } finally {
        provider.close();
        provider.closeAllConnections();
      }
    });
  }
});

test('upgrade requires a verified Stripe price, a session and a final confirmation', async ({ page }) => {
  const calls = await services(page);
  calls.quoted = false;
  await page.goto('/pricing');
  await page.getByRole('button', { name: 'Upgrade to Pro' }).click();
  await expect(page.getByText(/Checkout is paused/)).toBeVisible();
  expect(calls.checkout).toHaveLength(0);
  calls.quoted = true;
  await page.getByRole('button', { name: 'Recheck price' }).click();
  await page.getByRole('button', { name: 'Sign in to continue' }).click();
  await signIn(page);
  await expect(page.getByText(/79.00 USD per month/)).toBeVisible();
  expect(calls.checkout).toHaveLength(0);
  await page.getByRole('button', { name: 'Continue to Stripe' }).click();
  await expect(page).toHaveURL('https://checkout.stripe.com/c/pay/fixture');
  expect(calls.checkout).toMatchObject([{ price_id: 'price_pro_test' }]);
});

for (const kind of ['spec', 'failure'] as const) {
  test(kind + ' opens sign-in on a partial draft without submitting invalid data', async ({ page }) => {
    const calls = await services(page);
    await page.goto(kind === 'spec' ? '/tool' : '/failure');
    const submit = page.getByTestId(kind + '-submit');
    await submit.click();
    await expect(page.getByRole('dialog', { name: 'Sign in to Gravix' })).toBeVisible();
    await page.keyboard.press('Escape');
    const first = page.getByTestId(kind + '-substrate-a');
    await first.fill('Aluminum');
    await first.press('Tab');
    await submit.click();
    await expect(page.getByText(/continue your draft/)).toBeVisible();
    await signIn(page);
    await expect(page.getByText(/remaining this month/)).toBeVisible();
    await expect(first).toHaveValue('Aluminum');
    await expect(page.getByTestId(kind + '-substrate-b')).toHaveValue('');
    expect(calls.specs.length + calls.failures.length).toBe(0);
  });
}

for (const scenario of [
  { path: '/tool', input: '[data-testid="spec-substrate-a"]', value: 'Steel' },
  { path: '/guides', input: 'main input[type=search]', value: 'aluminum peel' },
  { path: '/auth/error', input: '#retry-email', value: 'engineer@example.invalid' },
]) {
  test('waits for scripts before accepting edits at ' + scenario.path, async ({ page }) => {
    await services(page);
    let release!: () => void;
    const waiting = new Promise<void>(resolve => { release = resolve; });
    await page.route(/\/_next\/static\/.*\.js(\?|$)/, async route => {
      await waiting;
      await route.continue();
    });
    const field = page.locator(scenario.input);
    try {
      await page.goto(scenario.path, { waitUntil: 'commit' });
      await expect(field).toBeVisible();
      await expect(field).toBeDisabled();
    } finally {
      release();
    }
    await expect(field).toBeEditable();
    await field.fill(scenario.value);
    if (scenario.path === '/tool') await page.getByTestId('spec-substrate-b').fill('ABS');
    await expect(field).toHaveValue(scenario.value);
  });
}

test('sign-in and signup stay inside a narrow viewport with keyboard focus contained', async ({ page }) => {
  await services(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/tool');
  await fill(page, 'spec');
  const modal = page.getByRole('dialog');
  await expect(page.getByTestId('auth-email')).toBeFocused();
  for (const view of ['sign-in', 'signup']) {
    if (view === 'signup') await page.getByTestId('auth-signup-link').click();
    await expect(modal).toBeVisible();
    const fit = await modal.evaluate(dialog => {
      const box = dialog.getBoundingClientRect();
      return {
        inBounds: box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight,
        horizontalOverflow: dialog.scrollWidth - dialog.clientWidth,
        pageLocked: getComputedStyle(document.body).overflow === 'hidden',
      };
    });
    expect(fit).toEqual({ inBounds: true, horizontalOverflow: 0, pageLocked: true });
    await page.keyboard.press('Tab');
    await expect.poll(() => modal.evaluate(el => el.contains(document.activeElement))).toBe(true);
  }
  await page.getByTestId('auth-modal-close').click();
  await expect(page.getByTestId('spec-substrate-a')).toHaveValue('Steel');
});

test('an inaccessible investigation or unavailable audit cannot show a sample report', async ({ page }) => {
  await services(page, 'team');
  let mode: 'denied' | 'unavailable' | 'empty' | 'recorded' = 'denied';
  const fields = { id: 'qa-private', title: 'Fixture review', status: 'open', severity: 'minor',
    team_lead_user_id: 'qa-lead', investigation_number: 'QA-123',
    created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };
  await page.route(/\/v1\/investigations\/qa-private(?:\/|$)/, async route => {
    const req = route.request();
    if (req.method() !== 'GET') return route.fallback();
    const endpoint = new URL(req.url()).pathname.split('/').pop();
    const headers = { 'Access-Control-Allow-Origin': '*' };
    if (mode === 'denied' || (mode === 'unavailable' && endpoint === 'audit')) {
      return route.fulfill({ headers, status: mode === 'denied' ? 403 : 503, json: {} });
    }
    const data: Record<string, unknown> = {
      'qa-private': fields, team: [{ user_id: 'qa-lead', display_name: 'Fixture Lead' }],
      signatures: mode === 'recorded' ? [{ discipline: 'D1', id: 'recorded' }] : [],
      audit: mode === 'recorded' ? [{ id: 'entry', event_type: 'report_generated',
        event_detail: 'Fixture report generated', created_at: fields.created_at }] : [],
    };
    return route.fulfill({ headers, json: data[endpoint!] || [] });
  });
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto('/investigations/qa-private');
  await signIn(page);
  const error = page.getByText(/Unable to load the investigation/);
  await expect(error).toBeVisible();
  await expect(page.getByTestId('investigation-download-pdf')).toHaveCount(0);
  mode = 'unavailable';
  const failedAudit = page.waitForResponse(r => r.url().endsWith('/audit') && r.status() === 503);
  await page.getByRole('button', { name: 'Try again' }).click();
  await failedAudit;
  await expect(error).toBeVisible();
  await expect(page.getByTestId('investigation-detail')).toHaveCount(0);
  mode = 'empty';
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByTestId('investigation-download-pdf')).toBeVisible();
  await expect(page.getByText('Fixture Lead').first()).toBeVisible();
  await expect(page.getByText('D1 signed off')).toHaveCount(0);
  await page.getByRole('button', { name: 'Audit Log' }).click();
  await expect(page.getByText('No activity recorded yet.')).toBeVisible();
  mode = 'recorded';
  await page.reload();
  await expect(page.getByText('D1 signed off')).toBeVisible();
  await page.getByRole('button', { name: 'Audit Log' }).click();
  await expect(page.getByText('Fixture report generated')).toBeVisible();
});

test('material search and sign-in keep phone-sized tap targets and full-width tablet panels', async ({ page }) => {
  await services(page);
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto('/tool');
  const material = page.getByTestId('spec-substrate-a');
  await expect(material).toBeEnabled();
  await material.click();
  const option = page.getByRole('button', { name: 'Aluminum 6061-T6', exact: true });
  await expect(option).toBeVisible();
  await expect(material).toHaveCSS('font-size', '16px');

  const undersized = (selector: string) => page.locator(selector).evaluateAll(nodes => nodes.flatMap(node => {
    const rect = node.getBoundingClientRect();
    if (!rect.height || !rect.width || (rect.width >= 44 && rect.height >= 44)) return [];
    return [node.getAttribute('aria-label') || node.textContent?.trim()];
  }));
  expect(await undersized('header button, header a, [data-combobox-item]')).toEqual([]);
  await option.click();
  await expect(material).toHaveValue('Aluminum 6061-T6');
  await material.click();
  await expect(option).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(option).toBeHidden();
  expect(await undersized('button[aria-label="Clear Substrate 1"]')).toEqual([]);
  await page.getByTestId('nav-sign-in').click();
  await expect(page.getByTestId('auth-email')).toBeFocused();
  for (const action of ['sign-in', 'sign-up']) {
    if (action === 'sign-up') await page.getByTestId('auth-signup-link').click();
    // Radix scales the dialog during its entrance animation. Measure after it settles.
    await expect.poll(() => undersized('[role="dialog"] button, [role="dialog"] input')).toEqual([]);
  }
  await page.getByTestId('auth-modal-close').click();
  await expect(material).toHaveValue('Aluminum 6061-T6');
  await page.setViewportSize({ width: 820, height: 900 });
  await expect.poll(() => material.evaluate(node => node.closest('form')!.getBoundingClientRect().width)).toBeGreaterThan(650);
  await page.goto('/failure');
  await expect(page.getByTestId('failure-description')).toHaveCSS('font-size', '16px');
});

test.describe('email confirmation', () => {
  const code = '83c34ec9-0f0c-4adc-bba5-0a102a7b5eb8';
  const hash = 'pkce_' + 'a'.repeat(64);
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
    'access-control-allow-methods': '*' };
  const reply = {
    user: { id: 'fixture', email: 'engineer@example.invalid', aud: 'authenticated', role: 'authenticated',
      app_metadata: {}, user_metadata: {} },
    token_type: 'bearer', access_token: 'fixture-access-token', refresh_token: 'fixture-refresh', expires_in: 3600,
  };

  test('an email opened in a separate browser completes in the requesting tab without another send', async ({ page, browser }) => {
    const calls = await services(page);
    let sends = 0;
    let exchanges = 0;
    page.on('request', request => {
      if (request.method() === 'POST' && request.url().includes('/auth/v1/otp')) sends++;
    });
    await page.route('**/auth/v1/token?grant_type=pkce', route => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      const body = route.request().postDataJSON();
      expect(body.auth_code).toBe(code);
      expect(createHash('sha256').update(body.code_verifier).digest('base64url')).toBe(calls.challenge);
      exchanges++;
      return route.fulfill({ headers, json: reply });
    });
    await page.goto('/history');
    await page.getByTestId('auth-email').fill(reply.user.email);
    await page.getByRole('button', { name: 'Send magic link' }).click();
    await expect(page.getByText('Check your inbox')).toBeVisible();
    const other = await browser.newContext({ viewport: { width: 320, height: 568 } });
    try {
      const emailApp = await other.newPage();
      await services(emailApp);
      const callback = new URL(calls.magicLink);
      callback.searchParams.set('code', code);
      await emailApp.goto(callback.href);
      await expect(emailApp.getByRole('button', { name: 'Copy one-time code' })).toBeVisible();
      await expect(emailApp).toHaveURL(/\/auth\/confirm$/);
      await expect(emailApp.getByRole('button', { name: 'Send new link' })).toHaveCount(0);
      expect(await emailApp.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      expect(exchanges).toBe(0);
      await page.getByLabel('One-time code').fill(await emailApp.locator('code').innerText());
      await page.getByRole('button', { name: 'Verify code' }).click();
      await expect(page.getByRole('heading', { name: 'Analysis History' })).toBeVisible();
      expect(exchanges).toBe(1);
      expect(sends).toBe(1);
    } finally {
      await other.close();
    }
  });

  for (const type of ['email', 'recovery']) {
    test(type + ' link works without request cookies and waits for a deliberate click', async ({ page, baseURL }) => {
      await services(page);
      let verifications = 0;
      await page.route('**/auth/v1/verify', route => {
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        expect(route.request().postDataJSON()).toMatchObject({ token_hash: hash, type });
        verifications++;
        return route.fulfill({ headers, json: reply });
      });
      const next = new URL('/auth/callback?next=%2Fhistory', baseURL);
      const params = new URLSearchParams({ type, token_hash: hash, return_to: next.href });
      await page.goto('/auth/confirm#' + params);
      const button = page.getByRole('button', { name: type === 'email' ? 'Continue to Gravix' : 'Continue to password reset' });
      await expect(button).toBeVisible();
      await expect(page).toHaveURL(/\/auth\/confirm$/);
      expect(verifications).toBe(0);
      await button.click();
      await expect(page).toHaveURL(type === 'email' ? /\/history$/ : /\/auth\/reset$/);
      expect(verifications).toBe(1);
    });
  }

  test('emailed digits verify against the requested address and resume a single draft', async ({ page }) => {
    const calls = await services(page);
    let count = 0;
    await page.route('**/auth/v1/verify', route => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      expect(route.request().postDataJSON()).toMatchObject({ email: reply.user.email, token: '12345678', type: 'email' });
      count++;
      return route.fulfill({ headers, json: reply });
    });
    await page.goto('/failure');
    await fill(page, 'failure');
    await page.getByTestId('auth-email').fill(reply.user.email);
    await page.getByRole('button', { name: 'Send magic link' }).click();
    await page.getByLabel('One-time code').fill('12345678');
    await page.getByRole('button', { name: 'Verify code' }).click();
    await expect.poll(() => calls.failures.length).toBe(1);
    await expect(page.getByTestId('auth-modal')).toBeHidden();
    expect(count).toBe(1);
    expect(calls.failures).toMatchObject([{ substrate_a: 'Steel', substrate_b: 'ABS' }]);
  });

  test('an invalid or used token cannot sign in or send a new email', async ({ page }) => {
    const calls = await services(page);
    let verifies = 0;
    await page.route('**/auth/v1/verify', route => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      verifies++;
      return route.fulfill({ status: 403, headers, json: { error_code: 'otp_expired', msg: 'Expired' } });
    });
    await page.goto('/auth/confirm#token_hash=' + hash + '&type=arbitrary');
    await expect(page.getByText('This link is incomplete')).toBeVisible();
    expect(verifies).toBe(0);
    await page.goto('/auth/confirm?new=1#type=email&token_hash=' + hash + '&return_to=https://example.invalid/');
    await page.getByRole('button', { name: 'Continue to Gravix' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText('expired');
    await expect(page).toHaveURL(/\/auth\/confirm$/);
    expect(verifies).toBe(1);
    expect(calls.magicLink).toBe('');
  });
});

test('email confirmation refuses third-party return URLs even after a valid verification', async ({ page }) => {
  await services(page);
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await page.route('**/auth/v1/verify', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    return route.fulfill({ headers, json: {
      user: { id: 'fixture', email: 'engineer@example.invalid', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} },
      token_type: 'bearer', access_token: 'fixture-access-token', refresh_token: 'fixture-refresh', expires_in: 3600,
    } });
  });
  const params = new URLSearchParams({ type: 'email', token_hash: 'a'.repeat(64), return_to: 'https://example.invalid/auth/callback?next=/history' });
  await page.goto('/auth/confirm#' + params);
  const safe = new URL('/dashboard', page.url());
  await page.getByRole('button', { name: 'Continue to Gravix' }).click();
  await expect(page).toHaveURL(safe.href);
});

test('email confirmation handles a throttled request without claiming it was sent', async ({ page }) => {
  await services(page);
  await page.route('**/auth/v1/otp?*', route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    return route.fulfill({ status: 429, headers, json: { code: 'over_email_send_rate_limit', msg: 'limit' } });
  });
  await page.goto('/auth/error?next=%2Fhistory');
  await page.getByLabel('Email address').fill('engineer@example.invalid');
  await page.getByRole('button', { name: 'Send new link' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('temporarily limited');
  await expect(page.getByText('Check your inbox')).toHaveCount(0);
});
