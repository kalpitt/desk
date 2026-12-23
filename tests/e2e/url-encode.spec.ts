import { expect, test } from '@playwright/test';
import { expectClean, watch } from './helpers.ts';

// URL encode and decode in a real browser: Hindi and ₹ round-trip, bad sequences are pointed at.

test('encodes and decodes Hindi and ₹, and points at a bad sequence', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/url-encode');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  const box = page.getByLabel('Text or encoded URL');
  const out = page.locator('[data-text-output]');
  await box.fill('किताब ₹500 & more');
  await expect(out).toHaveValue('%E0%A4%95%E0%A4%BF%E0%A4%A4%E0%A4%BE%E0%A4%AC%20%E2%82%B9500%20%26%20more');
  await page.getByLabel('Encode as').selectOption('full');
  await expect(out).toHaveValue('%E0%A4%95%E0%A4%BF%E0%A4%A4%E0%A4%BE%E0%A4%AC%20%E2%82%B9500%20&%20more');
  await page.getByLabel('Do', { exact: true }).selectOption('decode');
  await box.fill('%E0%A4%95+%E2%82%B9');
  await expect(out).toHaveValue('क+₹');
  await page.getByLabel('Spaces as + (form data)').check();
  await expect(out).toHaveValue('क ₹');
  await box.fill('100%');
  await expect(page.locator('[data-metrics]')).toContainText('Line1Column4');
  await expectClean(page, w);
});
