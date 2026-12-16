import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, PDFName, PDFNumber, PDFRawStream, StandardFonts } from '@cantoo/pdf-lib';
import { readFile } from 'node:fs/promises';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { makePng } from '../fixtures/hostile.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { codecs } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

// Sign PDF in a real browser: drawing on the pad, typing a name (Hindi too), a photo of a signature, the chosen page
// drawn under the box, and the saved file read back with pdf.js. Every file is made up here (rule 3).

type Upload = { name: string; mimeType: string; buffer: Buffer };

async function pdf(name: string, pages: number): Promise<Upload> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) doc.addPage([300, 400]).drawText(`Page ${i}`, { x: 20, y: 350, size: 20, font });
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

async function open(page: Page) {
  await page.goto('/sign-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const sign = (page: Page) => page.getByRole('button', { name: 'Sign PDF' }).click();

async function download(page: Page, name: string): Promise<Uint8Array> {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('link', { name: `Download ${name}` }).click({ timeout: 30_000 })]);
  return new Uint8Array(await readFile((await d.path())!));
}

/** How many pictures each page draws, and its text. */
async function pages(bytes: Uint8Array): Promise<{ images: number; text: string }[]> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const doc = await task.promise;
    const out: { images: number; text: string }[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i);
      const ops = await p.getOperatorList();
      const text = (await p.getTextContent()).items.map((it) => ('str' in it ? it.str : '')).join('');
      out.push({ images: ops.fnArray.filter((f) => f === OPS.paintImageXObject).length, text });
    }
    return out;
  } finally {
    await task.destroy();
  }
}

async function drawSquiggle(page: Page) {
  const pad = page.locator('[data-sig-pad]');
  await pad.scrollIntoViewIfNeeded();
  const b = (await pad.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.1, b.y + b.height * 0.6);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) await page.mouse.move(b.x + b.width * (0.1 + i * 0.04), b.y + b.height * (0.5 + 0.2 * Math.sin(i)));
  await page.mouse.up();
}

test('a drawn signature goes on the chosen page only, and that page is drawn under the box', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('फ़ॉर्म ₹.pdf', 3)]);
  await expect(page.locator('[data-region-empty]')).toHaveText(/^Page 1, drawn at/, { timeout: 30_000 });
  await drawSquiggle(page);
  await page.getByLabel('Page to sign').fill('2');
  await expect(page.locator('[data-region-empty]')).toHaveText(/^Page 2, drawn at/, { timeout: 30_000 });
  await sign(page);
  await expect(page.locator('.stamp')).toHaveText('SIGNED', { timeout: 30_000 });
  expect(await pages(await download(page, 'फ़ॉर्म ₹-signed-by-desk.pdf'))).toEqual([
    { images: 0, text: 'Page 1' },
    { images: 1, text: 'Page 2' },
    { images: 0, text: 'Page 3' },
  ]);
  await expectClean(page, w);
});

test('a typed name (Hindi too) and a photo of a signature both work', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('typed.pdf', 1)]);
  await expect(page.locator('[data-region-stage]')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('radio', { name: 'Type' }).check();
  await page.getByLabel('Your name, as you sign it').fill('कल्पित Test');
  await sign(page);
  expect((await pages(await download(page, 'typed-signed-by-desk.pdf')))[0]!.images).toBe(1);
  // The handwriting font loaded from this site, for Devanagari and Latin alike.
  expect(await page.evaluate(() => [...document.fonts].filter((f) => f.family.includes('Desk Signature') && f.status === 'loaded').length)).toBe(2);

  await page.getByRole('button', { name: 'Start again' }).click();
  await page.locator('[data-file-input]').setInputFiles([await pdf('photo.pdf', 1)]);
  await expect(page.locator('[data-region-stage]')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('radio', { name: 'Picture' }).check();
  await page.getByLabel('A photo or scan of your signature (PNG or JPG)').setInputFiles({ name: 'sig.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(photo(240, 80))) });
  await sign(page);
  expect((await pages(await download(page, 'photo-signed-by-desk.pdf')))[0]!.images).toBe(1);
  await expectClean(page, w);
});

/** Width and height of every picture embedded in a PDF. */
async function imageSizes(bytes: Uint8Array): Promise<[number, number][]> {
  const doc = await PDFDocument.load(bytes);
  const out: [number, number][] = [];
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || obj.dict.get(PDFName.of('Subtype')) !== PDFName.of('Image')) continue;
    out.push([(obj.dict.get(PDFName.of('Width')) as PDFNumber).asNumber(), (obj.dict.get(PDFName.of('Height')) as PDFNumber).asNumber()]);
  }
  return out;
}

test('a big sideways photo of a signature is shrunk to 1,600 pixels and kept upright', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('big-sig.pdf', 1)]);
  await expect(page.locator('[data-region-stage]')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('radio', { name: 'Picture' }).check();
  // Stored 3,000 x 1,000 with orientation 6, so it is seen 1,000 wide and 3,000 tall.
  const jpg = jpegWithMetadata(await codecs.encodeJpeg(photo(3000, 1000), 85), makeExif({ orientation: 6 }));
  await page.getByLabel('A photo or scan of your signature (PNG or JPG)').setInputFiles({ name: 'sig.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpg) });
  await sign(page);
  const sizes = await imageSizes(await download(page, 'big-sig-signed-by-desk.pdf'));
  // Decoded at 533 x 1,600 (upright, the same shape), then 8 pixels of margin on each side and shrunk back to 1,600.
  expect(sizes).toContainEqual([544, 1600]);
  await expectClean(page, w);
});

test('a signature picture that claims 50,000 x 50,000 pixels is refused before it is decoded', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('huge-sig.pdf', 1)]);
  await expect(page.locator('[data-region-stage]')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('radio', { name: 'Picture' }).check();
  await page.getByLabel('A photo or scan of your signature (PNG or JPG)').setInputFiles({ name: 'sig.png', mimeType: 'image/png', buffer: Buffer.from(makePng(50_000, 50_000)) });
  await sign(page);
  await expect(page.locator('[data-error]')).toHaveText('Draw, type or choose your signature first.', { timeout: 30_000 });
  await expectClean(page, w);
});

test('no signature, and a page the file does not have, get plain messages', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('short.pdf', 2)]);
  await expect(page.locator('[data-region-stage]')).toBeVisible({ timeout: 30_000 });
  await sign(page);
  await expect(page.locator('[data-error]')).toHaveText('Draw, type or choose your signature first.', { timeout: 30_000 });
  await drawSquiggle(page);
  await page.getByLabel('Page to sign').fill('5');
  await expect(page.locator('[data-region-empty]')).toHaveText(/^Page 5 of this PDF could not be drawn/, { timeout: 30_000 });
  await sign(page);
  await expect(page.locator('[data-error]')).toHaveText(/^short\.pdf does not have all the pages/, { timeout: 30_000 });
  await expectClean(page, w);
});
