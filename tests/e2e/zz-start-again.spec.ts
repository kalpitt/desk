import { expect, test, type Page } from '@playwright/test';
import { pdfWithText } from '../support/pdf-text.ts';
import { expectClean, startAgain, watch } from './helpers.ts';

// TEMPORARY measurement, not for merging: Start again right after a result, 25 times as the tests did it and 25 times
// with startAgain(), to see how often WebKit logs "Failed to load resource" each way. Removed before the PR is ready.

const upload = { name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdfWithText([['hi'], ['two']])) };

async function once(page: Page, wait: boolean) {
  const w = await watch(page);
  await page.goto('/compress-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await page.locator('[data-file-input]').setInputFiles([upload]);
  await page.getByRole('button', { name: 'Compress PDF' }).click();
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 60_000 });
  if (wait) await startAgain(page, 1);
  else await page.getByRole('button', { name: 'Start again' }).click();
  await expect(page.locator('[data-file-list] li')).toHaveCount(0);
  await page.waitForTimeout(500);
  await expectClean(page, w);
}

for (let i = 0; i < 25; i++) {
  test(`start again, as before ${i}`, async ({ page }) => once(page, false));
  test(`start again, with startAgain ${i}`, async ({ page }) => once(page, true));
}
