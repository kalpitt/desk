import { expect, test, type Page } from '@playwright/test';
import { degrees, PDFDocument } from '@cantoo/pdf-lib';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { makeLockedPdf } from '../fixtures/hostile.ts';
import { expectClean, watch } from './helpers.ts';

// Rotate PDF in a real browser. The download is opened with pdf.js in Node to read each page's saved rotation.
// Every file is made up here (rule 3).

type Upload = { name: string; mimeType: string; buffer: Buffer };

async function pdf(name: string, pages: number, rotation = 0): Promise<Upload> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([300, 400]).setRotation(degrees(rotation));
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

async function open(page: Page) {
  await page.goto('/rotate-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const run = (page: Page) => page.getByRole('button', { name: 'Rotate PDF' }).click();

async function download(page: Page, name: string): Promise<Uint8Array> {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: `Download ${name}` }).click()]);
  return new Uint8Array(await readFile((await d.path())!));
}

async function rotations(bytes: Uint8Array): Promise<number[]> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const doc = await task.promise;
    const out: number[] = [];
    for (let i = 1; i <= doc.numPages; i++) out.push((await doc.getPage(i)).rotate);
    return out;
  } finally {
    await task.destroy();
  }
}

test('turns the listed pages and saves the turn in the file', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('स्कैन ₹.pdf', 5)]);
  await page.getByLabel('Turn').selectOption('180');
  await page.getByLabel(/^Pages/).fill('2, 4-');
  await run(page);
  await expect(page.locator('.stamp')).toHaveText('ROTATED', { timeout: 30_000 });
  expect(await rotations(await download(page, 'स्कैन ₹-rotated-by-desk.pdf'))).toEqual([0, 180, 0, 180, 180]);
  await expectClean(page, w);
});

test('every page by default, in each of several files', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('one.pdf', 2), await pdf('two.pdf', 1, 90)]);
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 30_000 });
  expect(await rotations(await download(page, 'one-rotated-by-desk.pdf'))).toEqual([90, 90]);
  expect(await rotations(await download(page, 'two-rotated-by-desk.pdf'))).toEqual([180]);
  await expectClean(page, w);
});

test('a page the file does not have, and a locked file, get plain errors', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('short.pdf', 2)]);
  await page.getByLabel(/^Pages/).fill('3');
  await run(page);
  await expect(page.locator('[data-error]')).toHaveText('short.pdf does not have all the pages in your list. Check the page numbers, then try again.', { timeout: 30_000 });
  await page.getByLabel(/^Pages/).fill('one');
  await run(page);
  await expect(page.locator('[data-error]')).toHaveText('The page list could not be read. Write page numbers and ranges like 1, 3-5, 8.');
  await page.getByLabel(/^Pages/).fill('');
  await page.locator('[data-file-input]').setInputFiles([{ name: 'secret.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makeLockedPdf()) }]);
  await run(page);
  await expect(page.locator('[data-error]')).toHaveText(/^secret\.pdf is password-protected/, { timeout: 30_000 });
  await expectClean(page, w);
});
