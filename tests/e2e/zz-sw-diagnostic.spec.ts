import { expect, test, type Page } from '@playwright/test';
import { watch } from './helpers.ts';

// TEMPORARY diagnostic (draft PR, never merged): does a page load hang in Firefox when it starts while the service
// worker is still installing or taking over? Leaves a tool page at different moments after it loaded, then loads
// two more pages, like handoff.spec.ts:303.

async function hop(page: Page, delayMs: number, routed: boolean) {
  if (routed) await watch(page);
  await page.goto('/resize-image');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await page.waitForTimeout(delayMs);
  await page.goto('/', { timeout: 10_000 });
  await page.waitForTimeout(delayMs);
  await page.goto('/compress-image#from-home', { timeout: 10_000 });
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await page.goto('/word-counter', { timeout: 10_000 });
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

for (const delay of [0, 50, 100, 200, 300, 400, 600, 800, 1000, 1500, 2000, 3000]) {
  test(`routed, leaving ${delay} ms after load`, async ({ page }) => {
    await hop(page, delay, true);
  });
  test(`not routed, leaving ${delay} ms after load`, async ({ page }) => {
    await hop(page, delay, false);
  });
}
