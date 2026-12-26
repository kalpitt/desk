import { expect, test, type Page } from '@playwright/test';
import { degrees, PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { expectClean, watch } from './helpers.ts';

// Crop PDF in a real browser: page 1 drawn under the box, the number boxes, the keyboard, and the saved crop box,
// read back with pdf.js in Node. Every file is made up here (rule 3).

type Upload = { name: string; mimeType: string; buffer: Buffer };

async function pdf(name: string, pages: number, rotation = 0): Promise<Upload> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([300, 400]);
    page.drawText(`Page ${i + 1}`, { x: 20, y: 350, size: 14, font });
    page.setRotation(degrees(rotation));
  }
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

async function open(page: Page) {
  await page.goto('/crop-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const run = (page: Page) => page.getByRole('button', { name: 'Crop PDF' }).click();
const num = (page: Page, label: string) => page.locator('.region-numbers').getByLabel(label);

async function download(page: Page, name: string): Promise<Uint8Array> {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('link', { name: `Download ${name}` }).click({ timeout: 30_000 })]);
  return new Uint8Array(await readFile((await d.path())!));
}

/** Each page's seen box [left, bottom, right, top] and its text. */
async function pages(bytes: Uint8Array): Promise<{ view: number[]; text: string }[]> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const doc = await task.promise;
    const out: { view: number[]; text: string }[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i);
      const text = (await p.getTextContent()).items.map((it) => ('str' in it ? it.str : '')).join('');
      out.push({ view: p.view.map((n) => Math.round(n * 100) / 100), text });
    }
    return out;
  } finally {
    await task.destroy();
  }
}

test('page 1 is drawn under the box, and typed numbers crop every page, text intact', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('स्कैन ₹.pdf', 3)]);
  // A 300 by 400 page is drawn 1,600 pixels tall.
  await expect(page.locator('[data-region-empty]')).toHaveText('Page 1, drawn at 1,200 × 1,600 pixels. The numbers below use these pixels.', { timeout: 30_000 });
  await expect(page.locator('[data-region-stage]')).toBeVisible();
  await expect(num(page, 'Height')).toHaveValue('1600');
  // Keep the top half.
  await num(page, 'Height').fill('800');
  await run(page);
  await expect(page.locator('.stamp')).toHaveText('CROPPED', { timeout: 30_000 });
  const got = await pages(await download(page, 'स्कैन ₹-cropped-by-desk.pdf'));
  expect(got.map((p) => p.view)).toEqual([
    [0, 200, 300, 400],
    [0, 200, 300, 400],
    [0, 200, 300, 400],
  ]);
  expect(got.map((p) => p.text)).toEqual(['Page 1', 'Page 2', 'Page 3']);
  await expectClean(page, w);
});
