import { expect, test } from '@playwright/test';
import { makePdf, makePng } from '../fixtures/hostile.ts';

test('a file chosen on the home page filters the directory to tools that can open it', async ({ page }) => {
  await page.goto('/');
  // The test build has every real tool plus the test-only echo tool.
  const all = await page.locator('.card').count();
  expect(all).toBeGreaterThan(1);
  await page.locator('[data-home-input]').setInputFiles({ name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makePdf()) });
  await expect(page.locator('[data-home-status]')).toHaveText('Tools that can open this PDF file are shown below.');
  await expect(page.locator('.card', { hasText: 'Test echo' })).toBeVisible();
  await expect(page.locator('.card', { hasText: 'Merge PDF' })).toBeVisible();

  // A PNG hides the tools that cannot open it.
  await page.locator('[data-home-input]').setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from(makePng(4, 4)) });
  await expect(page.locator('[data-home-status]')).toHaveText('Tools that can open this PNG file are shown below.');
  await expect(page.locator('.card', { hasText: 'Test echo' })).toBeVisible();
  await expect(page.locator('.card', { hasText: 'Merge PDF' })).toBeHidden();

  // No tool opens GIF files (Extract ZIP made ZIP files openable, so this used to be a ZIP).
  await page.locator('[data-home-input]').setInputFiles({ name: 'x.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a\x01\x00\x01\x00', 'latin1') });
  await expect(page.locator('[data-home-status]')).toHaveText('No tool here can open that file yet. All tools are shown below.');
  await expect(page.locator('.card:visible')).toHaveCount(all);
});
