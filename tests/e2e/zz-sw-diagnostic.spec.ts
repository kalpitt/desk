import { expect, test, type Page } from '@playwright/test';
import { watch } from './helpers.ts';

// TEMPORARY diagnostic (draft PR, never merged): does a page load hang in Firefox once the service worker controls
// the page? Compares Playwright's request routing (watch) with no routing.

async function controlled(page: Page) {
  await page.goto('/merge-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 20_000 }).toBe(true);
}

for (let i = 0; i < 6; i++) {
  test(`with routing, a page loads once the service worker controls the page ${i}`, async ({ page }) => {
    await watch(page);
    await controlled(page);
    await page.goto('/word-counter', { timeout: 10_000 });
    await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  });

  test(`without routing, a page loads once the service worker controls the page ${i}`, async ({ page }) => {
    await controlled(page);
    await page.goto('/word-counter', { timeout: 10_000 });
    await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  });
}
