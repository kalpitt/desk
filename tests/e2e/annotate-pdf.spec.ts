import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { readFile } from 'node:fs/promises';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { expectClean, watch } from './helpers.ts';

// Annotate PDF in a real browser: adding, dragging, moving with the keyboard and deleting marks, marks on two pages,
// Hindi text drawn by the browser, and the saved file read back with pdf.js. Every file is made up here (rule 3).

type Upload = { name: string; mimeType: string; buffer: Buffer };

async function pdf(name: string, pages: number): Promise<Upload> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) doc.addPage([300, 400]).drawText(`Page ${i}`, { x: 20, y: 350, size: 20, font });
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

async function open(page: Page) {
  await page.goto('/annotate-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const save = (page: Page) => page.getByRole('button', { name: 'Save marked PDF' }).click();
const add = (page: Page, what: string) => page.getByRole('button', { name: what, exact: true }).click();
const count = (page: Page) => page.locator('[data-marks-count]');
const value = async (page: Page) => JSON.parse((await page.locator('#opt-marks').inputValue()) || '[]') as { page: number; kind: string; x: number; y: number }[];

async function download(page: Page, name: string): Promise<Uint8Array> {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('link', { name: `Download ${name}` }).click({ timeout: 30_000 })]);
  return new Uint8Array(await readFile((await d.path())!));
}

/** Each page's text, pictures and drawn shapes. */
async function pages(bytes: Uint8Array): Promise<{ text: string; images: number; paths: number }[]> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const doc = await task.promise;
    const out = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i);
      const ops = await p.getOperatorList();
      const text = (await p.getTextContent()).items.map((it) => ('str' in it ? it.str : '')).join('');
      out.push({ text, images: ops.fnArray.filter((f) => f === OPS.paintImageXObject).length, paths: ops.fnArray.filter((f) => f === OPS.constructPath).length });
    }
    return out;
  } finally {
    await task.destroy();
  }
}

test('marks on two pages: typed text with ₹, a white box, a line and a box, dragged and moved by keyboard', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await expect(page.getByRole('button', { name: 'Add text', exact: true })).toBeDisabled();
  await page.locator('[data-file-input]').setInputFiles([await pdf('bill ₹.pdf', 3)]);
  await expect(page.locator('[data-marks-empty]')).toHaveText(/^Page 1\./, { timeout: 30_000 });

  await add(page, 'Add text');
  // The Text box gets the focus, so typing goes straight into the new mark.
  await page.keyboard.type('Total ₹500');
  await expect(page.locator('.mark-text')).toHaveText('Total ₹500');

  // Drag the text mark to the right and down.
  const text = page.locator('.mark-text');
  await text.scrollIntoViewIfNeeded();
  const before = (await value(page))[0]!;
  const b = (await text.boundingBox())!;
  await page.mouse.move(b.x + 10, b.y + 5);
  await page.mouse.down();
  await page.mouse.move(b.x + 40, b.y + 45, { steps: 5 });
  await page.mouse.up();
  const dragged = (await value(page))[0]!;
  expect(dragged.x).toBeGreaterThan(before.x + 0.05);
  expect(dragged.y).toBeGreaterThan(before.y + 0.05);

  await add(page, 'Add white box');
  // Arrow keys move the picked mark by 1% of the page.
  const white = (await value(page))[1]!;
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect((await value(page))[1]!.x).toBeCloseTo(white.x + 0.02, 5);
  await expect(count(page)).toHaveText('2 marks on this page.');

  await page.getByLabel('Page to work on').fill('3');
  await expect(page.locator('[data-marks-empty]')).toHaveText(/^Page 3\./, { timeout: 30_000 });
  await expect(page.locator('.mark')).toHaveCount(0);
  await add(page, 'Add line');
  await add(page, 'Add box');
  await page.getByLabel('Colour').selectOption('red');
  await expect(count(page)).toHaveText('2 marks on this page, 4 in all.');

  await save(page);
  await expect(page.locator('.stamp')).toHaveText('MARKED', { timeout: 30_000 });
  const out = await pages(await download(page, 'bill ₹-marked-by-desk.pdf'));
  expect(out[0]!.text.replace(/ /g, '')).toBe('Page1Total₹500');
  expect(out[0]!.paths).toBeGreaterThanOrEqual(1);
  expect(out[1]).toEqual({ text: 'Page 2', images: 0, paths: 0 });
  expect(out[2]!.text).toBe('Page 3');
  expect(out[2]!.paths).toBeGreaterThanOrEqual(2);
  await expectClean(page, w);
});

test('Hindi words are drawn as a picture of the text, with a notice', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('form.pdf', 1)]);
  await expect(page.locator('[data-marks-stage]')).toBeVisible({ timeout: 30_000 });
  await add(page, 'Add text');
  await page.getByLabel('Text', { exact: true }).fill('कुल राशि ₹500');
  await page.getByLabel('Size').selectOption('l');
  await save(page);
  await expect(page.locator('[data-notice]')).toHaveText(/added as a picture of the text/, { timeout: 30_000 });
  const out = await pages(await download(page, 'form-marked-by-desk.pdf'));
  expect(out[0]).toMatchObject({ text: 'Page 1', images: 1 });
  // The fonts came from this site, for Latin and Devanagari alike.
  expect(await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /\.woff2?$/.test(e.name) && e.name.startsWith(location.origin)).length)).toBeGreaterThan(0);
  await expectClean(page, w);
});

test('nothing added, and a deleted mark, get plain messages', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('empty.pdf', 1)]);
  await expect(page.locator('[data-marks-stage]')).toBeVisible({ timeout: 30_000 });
  await save(page);
  await expect(page.locator('[data-error]')).toHaveText('Add something to a page first: text, a white box, a box or a line.', { timeout: 30_000 });

  await add(page, 'Add box');
  await expect(count(page)).toHaveText('1 mark on this page.');
  await page.getByRole('button', { name: 'Delete this mark' }).click();
  await expect(count(page)).toHaveText('0 marks on this page.');
  await add(page, 'Add line');
  await page.keyboard.press('Delete');
  await expect(page.locator('#opt-marks')).toHaveValue('');
  // A text mark left empty adds nothing.
  await add(page, 'Add text');
  await save(page);
  await expect(page.locator('[data-error]')).toHaveText(/^Add something to a page first/, { timeout: 30_000 });
  await expectClean(page, w);
});
