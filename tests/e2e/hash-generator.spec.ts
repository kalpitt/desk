import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { expectClean, watch } from './helpers.ts';

// Hash generator in a real browser: text and a file give the same hashes as Node, and a check against an expected hash.

test('hashes text and a file exactly like Node, and checks an expected hash', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/hash-generator');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  const out = page.locator('[data-text-output]');
  await page.getByLabel('Text to hash').fill('किताब ₹500');
  await expect(out).toHaveValue(new RegExp(`SHA-256: ${createHash('sha256').update('किताब ₹500').digest('hex')}`));
  const file = Buffer.from(Array.from({ length: 300_000 }, (_, i) => i % 256));
  const sha = createHash('sha256').update(file).digest('hex');
  await page.getByLabel('Expected hash, to check (optional)').fill(sha.toUpperCase());
  await page.locator('[data-text-file]').setInputFiles({ name: 'installer.bin', mimeType: 'application/octet-stream', buffer: file });
  await expect(out).toHaveValue(new RegExp(`MD5: ${createHash('md5').update(file).digest('hex')}`));
  await expect(out).toHaveValue(/The expected hash matches SHA-256\./);
  await expectClean(page, w);
});
