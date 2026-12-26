import { expect, test, type Page } from '@playwright/test';
import { expectClean, watch } from './helpers.ts';

// Base64 in a real browser: text round-trips with Hindi and ₹, files encode, binary decodes to a real file.

async function open(page: Page) {
  await page.goto('/base64');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const output = (page: Page) => page.locator('[data-text-output]');

test('encodes and decodes Hindi and ₹ exactly, in both alphabets', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Text or Base64').fill('किताब ₹500?');
  await expect(output(page)).toHaveValue(Buffer.from('किताब ₹500?').toString('base64'));
  await page.getByLabel('Alphabet').selectOption('url');
  await expect(output(page)).toHaveValue(Buffer.from('किताब ₹500?').toString('base64url'));
  await page.getByLabel('Do', { exact: true }).selectOption('decode');
  await page.getByLabel('Text or Base64').fill(Buffer.from('किताब ₹500?').toString('base64url'));
  await expect(output(page)).toHaveValue('किताब ₹500?');
  await expectClean(page, w);
});
