import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from '@cantoo/pdf-lib';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { makeLockedPdf } from '../fixtures/hostile.ts';
import { expectClean, watch } from './helpers.ts';

// Add page numbers in a real browser: the fonts load from this site under the real CSP, and the download is read
// back with pdf.js in Node. Every file is made up here (rule 3).

async function pdf(name: string, pages: number) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([595, 842]);
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

async function texts(bytes: Uint8Array): Promise<string[]> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const doc = await task.promise;
    const out: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const tc = await (await doc.getPage(i)).getTextContent();
      out.push(tc.items.map((it) => ('str' in it ? it.str : '')).join('').replace(/\s+/g, ' ').trim());
    }
    return out;
  } finally {
    await task.destroy();
  }
}

async function open(page: Page) {
  await page.goto('/add-page-numbers');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const run = (page: Page) => page.getByRole('button', { name: 'Add page numbers' }).click();

async function download(page: Page, name: string): Promise<Uint8Array> {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: `Download ${name}` }).click()]);
  expect(d.suggestedFilename()).toBe(name);
  return new Uint8Array(await readFile((await d.path())!));
}

test('numbers every page, as real text', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('report.pdf', 3)]);
  await page.getByLabel('Style').selectOption('page-of-total');
  await run(page);
  await expect(page.locator('.stamp')).toHaveText('NUMBERED', { timeout: 30_000 });
  expect(await texts(await download(page, 'report-numbered-by-desk.pdf'))).toEqual(['Page 1 of 3', 'Page 2 of 3', 'Page 3 of 3']);
  await expectClean(page, w);
});

test('Hindi digits, a cover left out and another first number', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('chapter.pdf', 3)]);
  await page.getByLabel('Digits').selectOption('devanagari');
  await page.getByLabel('Style').selectOption('of-total');
  await page.getByLabel('First number').fill('9');
  await page.getByLabel('Leave the first page (a cover) without a number').check();
  await run(page);
  await expect(page.locator('.stamp')).toHaveText('NUMBERED', { timeout: 30_000 });
  expect(await texts(await download(page, 'chapter-numbered-by-desk.pdf'))).toEqual(['', '९ / १०', '१० / १०']);
  await expectClean(page, w);
});

test('a locked PDF gets a plain message', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'secret.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makeLockedPdf()) }]);
  await run(page);
  await expect(page.locator('[data-error]')).toHaveText(/^secret\.pdf is password-protected/, { timeout: 30_000 });
  await expectClean(page, w);
});
