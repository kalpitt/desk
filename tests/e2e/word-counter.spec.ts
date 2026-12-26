import { expect, test, type Page } from '@playwright/test';
import { expectClean, watch } from './helpers.ts';

// Word counter in a real browser: counts change as you type, Hindi and ₹ are counted right, nothing leaves the page.

async function open(page: Page) {
  await page.goto('/word-counter');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

/** The counts shown under the box, by label. */
async function counts(page: Page): Promise<Record<string, string>> {
  const dl = page.locator('[data-metrics]');
  await expect(dl).toBeVisible();
  const labels = await dl.locator('dt').allTextContents();
  const values = await dl.locator('dd').allTextContents();
  return Object.fromEntries(labels.map((l, i) => [l, values[i] ?? '']));
}

test('counts Hindi and ₹ correctly', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Your text').fill('मेरा नाम राम है।\nकिताब ₹500 की है।');
  await expect(page.locator('[data-metrics] dd').first()).toHaveText('8');
  const c = await counts(page);
  expect(c.Sentences).toBe('2');
  expect(c.Paragraphs).toBe('2');
  await expectClean(page, w);
});
