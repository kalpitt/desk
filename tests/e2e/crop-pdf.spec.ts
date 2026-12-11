import { expect, test, type Page } from '@playwright/test';
import { degrees, PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { makeLockedPdf } from '../fixtures/hostile.ts';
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

test('after a click on the box the arrow keys move it, and only listed pages are cropped', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('two.pdf', 2)]);
  await expect(page.locator('[data-region-stage]')).toBeVisible({ timeout: 30_000 });
  await num(page, 'Width').fill('600');
  await num(page, 'Height').fill('800');
  await page.locator('[data-region-stage]').scrollIntoViewIfNeeded();
  await page.locator('[data-region-box]').click();
  await expect(page.locator('[data-region-box]')).toBeFocused();
  // One step is 1% of the longest side: 16 pixels. 25 steps right and 50 down = 400 and 800 pixels.
  for (let i = 0; i < 25; i++) await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 50; i++) await page.keyboard.press('ArrowDown');
  await expect(num(page, 'From left')).toHaveValue('400');
  await expect(num(page, 'From top')).toHaveValue('800');
  await page.getByLabel(/^Pages to crop/).fill('2');
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 30_000 });
  // From left 400 of 1,200 = 100 points; 600 wide = 150 points; the bottom half of the page.
  expect((await pages(await download(page, 'two-cropped-by-desk.pdf'))).map((p) => p.view)).toEqual([
    [0, 0, 300, 400],
    [100, 0, 250, 200],
  ]);
  await expectClean(page, w);
});

test('a turned page is drawn turned and cropped where the box is', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('turned.pdf', 1, 90)]);
  await expect(page.locator('[data-region-empty]')).toHaveText(/^Page 1, drawn at 1,600 × 1,200 pixels/, { timeout: 30_000 });
  // The left half on screen is the bottom half of the page in the file (its top is on the right).
  await num(page, 'Width').fill('800');
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 30_000 });
  expect((await pages(await download(page, 'turned-cropped-by-desk.pdf'))).map((p) => p.view)).toEqual([[0, 0, 300, 200]]);
  await expectClean(page, w);
});

test('the whole page gives the original back, and a locked file is not drawn and gets a plain error', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('plain.pdf', 1)]);
  await expect(page.locator('[data-region-stage]')).toBeVisible({ timeout: 30_000 });
  await run(page);
  await expect(page.locator('[data-notice]')).toHaveText(/^The box covers the whole page/, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Start again' }).click();
  await page.locator('[data-file-input]').setInputFiles([{ name: 'secret.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makeLockedPdf()) }]);
  await expect(page.locator('[data-region-empty]')).toHaveText(/^Page 1 of this PDF could not be drawn/, { timeout: 30_000 });
  await expect(page.locator('[data-region-stage]')).toBeHidden();
  await run(page);
  await expect(page.locator('[data-error]')).toHaveText(/^secret\.pdf is password-protected/, { timeout: 30_000 });
  await expectClean(page, w);
});
