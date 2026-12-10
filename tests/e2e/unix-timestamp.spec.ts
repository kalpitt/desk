import { expect, test } from '@playwright/test';
import { expectClean, watch } from './helpers.ts';

// Unix timestamp converter in a real browser.

test('converts a timestamp and a date, and refuses an impossible date', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/unix-timestamp');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  const box = page.getByLabel(/Timestamp or date/);
  const out = page.locator('[data-text-output]');
  await box.fill('1800000000000');
  await expect(out).toHaveValue(/Read as: milliseconds/);
  await expect(out).toHaveValue(/India \(IST\): Fri, 15 Jan, 2027, 1:30:00 pm/);
  await page.getByLabel('A date without a time zone is in').selectOption('ist');
  await box.fill('2027-01-15 13:30');
  await expect(out).toHaveValue(/Unix seconds: 1800000000\n/);
  await box.fill('2026-02-30');
  await expect(page.locator('[data-notice]')).toContainText('not valid');
  await expectClean(page, w);
});
