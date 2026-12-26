import { expect, test, type Page } from '@playwright/test';
import { expectClean, watch } from './helpers.ts';

// Find and replace in a real browser: replaces as you type, counts, and a runaway pattern is stopped by the time limit.

async function open(page: Page) {
  await page.goto('/find-and-replace');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const output = (page: Page) => page.locator('[data-text-output]');

test('replaces every match as you type, in Hindi and English, and counts them', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Your text').fill('किताब ₹500. Desk desk कि');
  await page.getByLabel('Find', { exact: true }).fill('desk');
  await page.getByLabel('Replace with').fill('मेज़');
  await expect(output(page)).toHaveValue('किताब ₹500. मेज़ मेज़ कि');
  await expect(page.locator('[data-metrics]')).toContainText('Replacements2');
  await page.getByLabel('Match capital and small letters exactly').check();
  await expect(output(page)).toHaveValue('किताब ₹500. Desk मेज़ कि');
  await expectClean(page, w);
});
