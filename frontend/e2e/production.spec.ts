import { test, expect } from '@playwright/test';

for (const width of [390, 1440]) {
  test.describe(`Production tools at ${width}px`, () => {
    test.use({ viewport: { width, height: 920 } });

    test('plan a run without an account and download the worksheet', async ({ page }) => {
      await page.goto('/');
      await page.getByRole('link', { name: 'Calculate usage', exact: true }).click();
      await expect(page.getByText('$0.09198', { exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const worksheet = page.getByRole('button', { name: 'Download trial worksheet' });
      await page.getByLabel('Accepted parts in trial').fill('0');
      await expect(worksheet).toBeDisabled();
      await page.getByLabel('Accepted parts in trial').fill('2000');
      await page.getByLabel('Usable bottles on hand').fill('5.5');
      await expect(page.getByText('31', { exact: true })).toBeVisible();
      const download = page.waitForEvent('download');
      await worksheet.click();
      expect((await download).suggestedFilename()).toBe('gravix-trial.txt');
      await expect(page.getByText(/share ownership/)).toBeVisible();
      await expect(page.locator('a[href^="https://gluemasters.com/"]')).toHaveCount(3);
    });

    test('distinguish missing evidence from a positive match', async ({ page }) => {
      await page.goto('/products');
      await page.getByLabel('Substrate A').selectOption('EPDM');
      await page.getByLabel('Substrate B').selectOption('Aluminum');
      await expect(page.getByText(/No reviewed sheet covers/)).toBeVisible();
      await expect(page.locator('article')).toHaveCount(0);
      await page.getByLabel('Substrate A').selectOption('Oak');
      await expect(page.locator('article')).toHaveCount(1);
      await expect(page.getByRole('link', { name: /Henkel TDS/ })).toHaveAttribute('href', /401-en_GL.pdf$/);
    });

    test('find the peel guide by material and failure mode', async ({ page }) => {
      await page.goto('/guides');
      await page.getByRole('searchbox').fill('aluminum peel');
      await expect(page.locator('main a')).toHaveCount(1);
      await page.locator('main a').click();
      await expect(page).toHaveURL(/guides\/epdm-aluminum-peel$/);
    });

    test('hide unavailable offers and preserve access to free tools', async ({ page }) => {
      await page.route('**/api/pricing/plans', route => route.fulfill({
        headers: { 'Access-Control-Allow-Origin': '*' },
        json: { source: 'default', currency: 'usd', plans: { pro: { monthly: 79 } } },
      }));
      await page.goto('/pricing');
      await expect(page.getByText('Price unavailable')).toHaveCount(2);
      await expect(page.getByRole('link', { name: 'Use free tools' })).toHaveAttribute('href', '/calculators');
      await page.getByRole('button', { name: 'Upgrade to Pro' }).click();
      const review = page.getByRole('dialog');
      await expect(review.getByText(/Checkout is paused/)).toBeVisible();
      await expect(review.getByRole('button', { name: 'Checkout unavailable' })).toBeDisabled();
      await expect(review.getByRole('button', { name: 'Recheck price' })).toBeEnabled();
    });
  });
}
