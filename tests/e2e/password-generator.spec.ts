import { expect, test } from '@playwright/test';
import { expectClean, watch } from './helpers.ts';

// Password generator in a real browser: a password is there when the page opens, options change it at once, the
// strength is shown in bits, and a weak setting or no characters at all is said plainly.

test('shows a strong password on opening, and follows the length and kinds of character', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/password-generator');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  const out = page.locator('[data-text-output]');
  await expect(out).toHaveValue(/^\S{20}\n$/);
  const first = await out.inputValue();
  for (const kind of [/[A-Z]/, /[a-z]/, /[0-9]/, /[^A-Za-z0-9\s]/]) expect(first).toMatch(kind);
  await expect(page.locator('[data-metrics]')).toContainText('Strength, in bits of randomness');
  await expect(page.locator('[data-notice]')).toBeHidden();

  await page.getByRole('button', { name: 'Make new passwords' }).click();
  await expect(out).not.toHaveValue(first);

  await page.getByLabel('Capital letters (A to Z)').uncheck();
  await page.getByLabel('Symbols, such as # % @').uncheck();
  await page.getByLabel('How many').fill('5');
  await expect.poll(async () => (await out.inputValue()).trim().split('\n').length).toBe(5);
  for (const p of (await out.inputValue()).trim().split('\n')) expect(p).toMatch(/^[a-z0-9]{20}$/);
  await expectClean(page, w);
});

test('a short password gets an honest warning, and no characters at all gets a plain error', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/password-generator');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await page.getByLabel('Capital letters (A to Z)').uncheck();
  await page.getByLabel('Symbols, such as # % @').uncheck();
  await page.getByLabel('Digits (0 to 9)').uncheck();
  await page.getByRole('slider', { name: 'Length' }).fill('8');
  // 8 small letters: 26 to the power 8 is about 37 bits.
  await expect(page.locator('[data-metrics]')).toContainText('37');
  await expect(page.locator('[data-notice]')).toHaveText(/^Under 80 bits/);
  await page.getByLabel('Small letters (a to z)').uncheck();
  await expect(page.locator('[data-error]')).toHaveText('Tick at least one kind of character.');
  await expectClean(page, w);
});
