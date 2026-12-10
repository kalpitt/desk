import { expect, test } from '@playwright/test';
import { expectClean, watch } from './helpers.ts';

// JWT decoder in a real browser, with a made-up token built here.

const b64url = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

test('decodes a made-up token, shows its times, and says the signature is not checked', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/jwt-decoder');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  const token = `${b64url({ alg: 'HS256' })}.${b64url({ name: 'किताब ₹500', exp: 1_000_000_000 })}.c2ln`;
  await page.getByLabel('Your token (JWT)').fill(`Bearer ${token}`);
  const out = page.locator('[data-text-output]');
  await expect(out).toHaveValue(/"name": "किताब ₹500"/);
  await expect(out).toHaveValue(/Expires \(exp\): 2001-09-09 01:46:40 UTC/);
  await expect(out).toHaveValue(/This token has expired\./);
  await expect(out).toHaveValue(/Signature: not checked\./);
  await page.getByLabel('Your token (JWT)').fill('only.two');
  await expect(page.locator('[data-notice]')).toContainText('not valid');
  await expectClean(page, w);
});
