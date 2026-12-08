import { expect, test } from '@playwright/test';
import { expectClean, watch } from './helpers.ts';

// Sort lines in a real browser: Hindi dictionary order, natural order and by number, as you change the option.

test('sorts Hindi and English, naturally and by number', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/sort-lines');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  const out = page.locator('[data-text-output]');
  const box = page.getByLabel('Your list, one item per line');
  await box.fill('कमल\nआम\nअनार\nbanana\napple');
  await expect(out).toHaveValue('apple\nbanana\nअनार\nआम\nकमल');
  await box.fill('file 10\nfile 2\nfile 1');
  await page.getByLabel('Sort', { exact: true }).selectOption('natural');
  await expect(out).toHaveValue('file 1\nfile 2\nfile 10');
  await box.fill('₹1,00,000\n₹950\nfree');
  await page.getByLabel('Sort', { exact: true }).selectOption('numberDesc');
  await expect(out).toHaveValue('₹1,00,000\n₹950\nfree');
  await expectClean(page, w);
});
