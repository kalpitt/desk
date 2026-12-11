import { expect, test } from '@playwright/test';
import { expectClean, watch } from './helpers.ts';

// Remove duplicate lines in a real browser: repeats go as you type, order is kept, counts are shown.

test('removes repeated lines, keeps order, and counts', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/remove-duplicate-lines');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  const out = page.locator('[data-text-output]');
  await page.getByLabel('Your list, one item per line').fill('Asha\nकिताब ₹500\nasha\nAsha \nकिताब ₹500\n');
  await expect(out).toHaveValue('Asha\nकिताब ₹500\nasha');
  await expect(page.locator('[data-metrics]')).toContainText('Lines removed2Lines kept3');
  await page.getByLabel('Treat capital and small letters as different').uncheck();
  await expect(out).toHaveValue('Asha\nकिताब ₹500');
  await expectClean(page, w);
});
