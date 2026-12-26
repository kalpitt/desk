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
