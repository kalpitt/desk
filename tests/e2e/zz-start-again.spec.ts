import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { compressPdf, type Codec } from '../../src/tools/compress-pdf/shrink.ts';
import { makeLockedPdf } from '../fixtures/hostile.ts';
import { pdfWithText } from '../support/pdf-text.ts';
import { expectClean, startAgain, watch } from './helpers.ts';

// TEMPORARY measurement, not for merging: the two WebKit tests that failed with "Failed to load resource", step for
// step, 20 times as they were and 20 times with startAgain(). Removed before the PR is ready.

const upload = (name: string, bytes: Uint8Array) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });

async function compressCase(page: Page, wait: boolean) {
  const w = await watch(page);
  await page.goto('/compress-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  const packed = (await compressPdf({ name: 'a.pdf', bytes: Uint8Array.from(pdfWithText([['hi']])).buffer }, 0, 'lossless', {} as Codec)).bytes;
  await page.locator('[data-file-input]').setInputFiles([upload('done.pdf', packed)]);
  await page.getByRole('button', { name: 'Compress PDF' }).click();
  await expect(page.locator('[data-notice]')).toHaveText(/could not be made smaller/, { timeout: 60_000 });
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /^Download done/ }).click()]);
  await d.path();
  if (wait) await startAgain(page, 1);
  else await page.getByRole('button', { name: 'Start again' }).click();
  await page.locator('[data-file-input]').setInputFiles([upload('secret.pdf', makeLockedPdf())]);
  await page.getByRole('button', { name: 'Compress PDF' }).click();
  await expect(page.locator('[data-error]')).toHaveText(/^secret\.pdf is password-protected/, { timeout: 30_000 });
  await expectClean(page, w);
}

async function splitPdf(name: string, pages: number) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) doc.addPage([300, 400]).drawText(`Page ${i}`, { x: 20, y: 350, size: 14, font });
  return upload(name, await doc.save());
}

async function splitCase(page: Page, wait: boolean) {
  const w = await watch(page);
  await page.goto('/split-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await page.locator('[data-file-input]').setInputFiles([await splitPdf('report.pdf', 3)]);
  await page.getByLabel('Split by').selectOption('every');
  await page.getByRole('button', { name: 'Split PDF' }).click();
  await expect(page.locator('[data-downloads] a')).toHaveCount(3, { timeout: 30_000 });
  if (wait) await startAgain(page, 1);
  else await page.getByRole('button', { name: 'Start again' }).click();
  await page.locator('[data-file-input]').setInputFiles([await splitPdf('report.pdf', 5)]);
  await page.getByLabel('Split by').selectOption('pick');
  await page.getByLabel(/^Pages to keep/).fill('5, 2');
  await page.getByRole('button', { name: 'Split PDF' }).click();
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 30_000 });
  await expectClean(page, w);
}

for (let i = 0; i < 20; i++) {
  test(`compress, as before ${i}`, async ({ page }) => compressCase(page, false));
  test(`compress, with startAgain ${i}`, async ({ page }) => compressCase(page, true));
  test(`split, as before ${i}`, async ({ page }) => splitCase(page, false));
  test(`split, with startAgain ${i}`, async ({ page }) => splitCase(page, true));
}
