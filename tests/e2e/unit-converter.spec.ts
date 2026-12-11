import { expect, test } from '@playwright/test';
import { expectClean, watch } from './helpers.ts';

// Unit converter in a real browser: the From list follows the category, results change as you type.

test('converts as you type and follows the category', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/unit-converter');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  const out = page.locator('[data-text-output]');
  await page.locator('#opt-lengthFrom').selectOption('in');
  await page.getByLabel('Value').fill('66');
  await expect(out).toHaveValue(/^66 inches is:\n\n/);
  await expect(out).toHaveValue(/\n167\.64 centimetres\n/);
  await page.getByLabel('Convert', { exact: true }).selectOption('temperature');
  await expect(page.locator('#opt-lengthFrom')).toBeHidden();
  await page.getByLabel('Value').fill('-40');
  await expect(out).toHaveValue(/-40 degrees Fahrenheit/);
  await page.getByLabel('Value').fill('-300');
  await expect(page.locator('[data-notice]')).toContainText('not valid');
  await expectClean(page, w);
});
