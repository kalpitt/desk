import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from '@cantoo/pdf-lib';
import { readFile } from 'node:fs/promises';
import { makeLockedPdf } from '../fixtures/hostile.ts';
import { pdfWithText } from '../support/pdf-text.ts';
import { expectClean, watch } from './helpers.ts';

// PDF to text in a real browser (pdf.js under the real CSP). Every file is made up here (rule 3).

const upload = (name: string, buffer: Uint8Array) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(buffer) });

async function open(page: Page) {
  await page.goto('/pdf-to-text');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const run = (page: Page) => page.getByRole('button', { name: 'Get text' }).click();

test('gets Hindi and ₹ text out of each page, to copy or download', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([upload('वेतन.pdf', pdfWithText([['वेतन पर्ची ₹1,00,000.50', 'Second line'], ['Page two text']]))]);
  await run(page);
  const expected = 'Page 1\n\nवेतन पर्ची ₹1,00,000.50\nSecond line\n\n\nPage 2\n\nPage two text';
  await expect(page.locator('[data-text-output]')).toHaveValue(expected, { timeout: 30_000 });
  await expect(page.locator('.stamp')).toHaveText('EXTRACTED');
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /^Download/ }).click()]);
  expect(d.suggestedFilename()).toBe('extracted-by-desk.txt');
  expect(await readFile((await d.path())!, 'utf8')).toBe(expected);
  await expectClean(page, w);
});

test('only chosen pages, without page numbers', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([upload('doc.pdf', pdfWithText([['one'], ['two'], ['three']]))]);
  await page.getByLabel(/^Pages/).fill('2-3');
  await page.getByLabel('Put the page number above each page').uncheck();
  await run(page);
  await expect(page.locator('[data-text-output]')).toHaveValue('two\n\nthree', { timeout: 30_000 });
  await expectClean(page, w);
});

test('a PDF without text says so, and a locked one gets a plain error', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const blank = await PDFDocument.create();
  blank.addPage([300, 400]);
  await page.locator('[data-file-input]').setInputFiles([upload('scan.pdf', await blank.save())]);
  await run(page);
  await expect(page.locator('[data-notice]')).toHaveText('No text was found. The pages may be scanned pictures of text, which this tool cannot read.', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Start again' }).click();
  await page.locator('[data-file-input]').setInputFiles([upload('secret.pdf', makeLockedPdf())]);
  await run(page);
  await expect(page.locator('[data-error]')).toHaveText(/^secret\.pdf is password-protected/, { timeout: 30_000 });
  await expectClean(page, w);
});
