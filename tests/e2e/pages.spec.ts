import { expect, test } from '@playwright/test';
import { allPages, expectClean, watch } from './helpers.ts';

for (const path of allPages()) {
  test(`${path} loads with no other hosts, console errors or CSP violations`, async ({ page }) => {
    const w = await watch(page);
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('footer')).toContainText('Built by Kalpit at his desk in Bengaluru');
    await expect(page.locator('footer').getByRole('link', { name: 'Built by Kalpit' })).toHaveAttribute('href', 'https://kalpit.me/systems/');
    await expect(page.locator('footer').getByRole('link', { name: 'More things Kalpit built with AI' })).toHaveAttribute('href', 'https://kalpit.me/#apps');
    await expect(page.locator('footer').getByRole('link', { name: 'Report a problem' })).toHaveAttribute('href', /^mailto:tiwari\.kalpit@gmail\.com\?subject=/);
    await page.waitForLoadState('networkidle');
    await expectClean(page, w);
  });
}

test('unknown pages return a real 404 with the desk 404 page', async ({ page }) => {
  const res = await page.goto('/no-such-tool');
  expect(res?.status()).toBe(404);
  await expect(page.locator('h1')).toHaveText('This page is not on the desk');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
});
