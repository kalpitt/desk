import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { readFile } from 'node:fs/promises';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { storedPng } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

// Add watermark to PDF in a real browser: the text is drawn with fonts from this site under the real CSP, and the
// download is read back with pdf.js in Node. Every file is made up here (rule 3).

async function pdf(name: string, pages: number) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) doc.addPage([595, 842]).drawText(`Clause ${i + 1}`, { x: 60, y: 700, size: 14, font });
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

async function pages(bytes: Uint8Array): Promise<{ images: number; text: string }[]> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const doc = await task.promise;
    const out = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const ops = await page.getOperatorList();
      const tc = await page.getTextContent();
      out.push({ images: ops.fnArray.filter((f) => f === OPS.paintImageXObject).length, text: tc.items.map((it) => ('str' in it ? it.str : '')).join('') });
    }
    return out;
  } finally {
    await task.destroy();
  }
}

async function open(page: Page) {
  await page.goto('/watermark-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

async function download(page: Page, name: string): Promise<Uint8Array> {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('link', { name: `Download ${name}` }).click({ timeout: 30_000 })]);
  return new Uint8Array(await readFile((await d.path())!));
}

test('Hindi text across the middle of every page, page text kept', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('contract.pdf', 2)]);
  await page.getByLabel('Text', { exact: true }).fill('केवल प्रति ₹');
  await page.getByRole('button', { name: 'Add watermark' }).click();
  expect(await pages(await download(page, 'contract-marked-by-desk.pdf'))).toEqual([
    { images: 1, text: 'Clause 1' },
    { images: 1, text: 'Clause 2' },
  ]);
  await expectClean(page, w);
});

test('a logo repeated on chosen pages only', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('deck.pdf', 3)]);
  await page.getByLabel('Watermark', { exact: true }).selectOption('logo');
  const px = { data: new Uint8ClampedArray(40 * 20 * 4).fill(200), width: 40, height: 20 };
  await page.getByLabel('Logo').setInputFiles([{ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(px)) }]);
  await page.getByLabel('Where').selectOption('tiled');
  await page.getByLabel(/^Pages/).fill('2');
  await page.getByRole('button', { name: 'Add watermark' }).click();
  const result = await pages(await download(page, 'deck-marked-by-desk.pdf'));
  expect(result[0]!.images).toBe(0);
  expect(result[1]!.images).toBeGreaterThan(4);
  expect(result[2]!.images).toBe(0);
  await expectClean(page, w);
});
