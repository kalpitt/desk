import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { expectClean, watch } from './helpers.ts';

// Split PDF in a real browser. Downloads are opened with pdf.js in Node to read each page's text.
// Every file is made up here (rule 3).

type Upload = { name: string; mimeType: string; buffer: Buffer };

async function pdf(name: string, pages: number): Promise<Upload> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) doc.addPage([300, 400]).drawText(`Page ${i}`, { x: 20, y: 350, size: 14, font });
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

async function texts(bytes: Uint8Array): Promise<string[]> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const doc = await task.promise;
    const out: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const tc = await (await doc.getPage(i)).getTextContent();
      out.push(tc.items.map((it) => ('str' in it ? it.str : '')).join(''));
    }
    return out;
  } finally {
    await task.destroy();
  }
}

async function open(page: Page) {
  await page.goto('/split-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const run = (page: Page) => page.getByRole('button', { name: 'Split PDF' }).click();

async function download(page: Page, name: string): Promise<Uint8Array> {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: `Download ${name}` }).click()]);
  return new Uint8Array(await readFile((await d.path())!));
}

test('splits by ranges into named parts, also as one ZIP', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('वेतन ₹.pdf', 6)]);
  await page.getByLabel(/^Ranges/).fill('1-2, 3-');
  await run(page);
  await expect(page.locator('.stamp')).toHaveText('SPLIT', { timeout: 30_000 });
  await expect(page.locator('[data-downloads] a')).toHaveText(['Download वेतन ₹-pages-1-2-split-by-desk.pdf', 'Download वेतन ₹-pages-3-6-split-by-desk.pdf']);
  expect(await texts(await download(page, 'वेतन ₹-pages-1-2-split-by-desk.pdf'))).toEqual(['Page 1', 'Page 2']);
  const [z] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download all as ZIP' }).click()]);
  expect(z.suggestedFilename()).toBe('split-by-desk.zip');
  const entries = unzipSync(new Uint8Array(await readFile((await z.path())!)));
  expect(await texts(entries['वेतन ₹-pages-3-6-split-by-desk.pdf']!)).toEqual(['Page 3', 'Page 4', 'Page 5', 'Page 6']);
  await expectClean(page, w);
});

test('every page its own file, and chosen pages into one file', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('report.pdf', 3)]);
  await page.getByLabel('Split by').selectOption('every');
  await run(page);
  await expect(page.locator('[data-downloads] a')).toHaveText(
    ['Download report-page-1-split-by-desk.pdf', 'Download report-page-2-split-by-desk.pdf', 'Download report-page-3-split-by-desk.pdf'],
    { timeout: 30_000 },
  );
  await page.getByRole('button', { name: 'Start again' }).click();
  await page.locator('[data-file-input]').setInputFiles([await pdf('report.pdf', 5)]);
  await page.getByLabel('Split by').selectOption('pick');
  await page.getByLabel(/^Pages to keep/).fill('5, 2');
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 30_000 });
  expect(await texts(await download(page, 'report-pages-5-2-split-by-desk.pdf'))).toEqual(['Page 5', 'Page 2']);
  await expectClean(page, w);
});

test('a range past the last page names the file', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('short.pdf', 2)]);
  await page.getByLabel(/^Ranges/).fill('1, 3');
  await run(page);
  await expect(page.locator('[data-error]')).toHaveText('short.pdf does not have all the pages in your list. Check the page numbers, then try again.', { timeout: 30_000 });
  await expectClean(page, w);
});
