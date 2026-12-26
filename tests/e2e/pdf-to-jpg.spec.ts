import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, rgb } from '@cantoo/pdf-lib';
import { readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import { sniff } from '../../src/shell/sniff.ts';
import { readHeader } from '../../src/shell/image-header.ts';
import * as fontkit from 'fontkit/core';
import { TTFFont } from 'fontkit/formats/TTFFont';
import { woffToSfnt } from '../../src/tools/add-page-numbers/woff.ts';
import { hostileFiles, makeLockedPdf } from '../fixtures/hostile.ts';
import { decodeJpeg, decodePng, initDecoders, rgbAt } from '../support/image-codecs.ts';
import { makeScans } from '../support/scans.ts';
import { expectClean, watch } from './helpers.ts';

// PDF to JPG in a real browser (pdf.js draws the pages under the real CSP). Downloads are decoded in Node:
// size in pixels for the resolution, and the colour drawn on each page. Every file is made up here (rule 3).

test.beforeAll(initDecoders);
fontkit.registerFormat(TTFFont);

/** Pages of 300 × 400 points; page n has a big square in its own colour in the middle. */
async function pdf(name: string, colours: [number, number, number][]): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
  const doc = await PDFDocument.create();
  for (const [r, g, b] of colours) doc.addPage([300, 400]).drawRectangle({ x: 50, y: 100, width: 200, height: 200, color: rgb(r, g, b) });
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

async function open(page: Page) {
  await page.goto('/pdf-to-jpg');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const run = (page: Page) => page.getByRole('button', { name: 'Convert pages' }).click();

async function download(page: Page, name: string): Promise<Uint8Array> {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: `Download ${name}` }).click()]);
  return new Uint8Array(await readFile((await d.path())!));
}

test('draws each page as a JPG at 150 dots per inch, also as one ZIP', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('रिपोर्ट ₹.pdf', [[1, 0, 0], [0, 0, 1]])]);
  await run(page);
  await expect(page.locator('.stamp')).toHaveText('CONVERTED', { timeout: 60_000 });
  const first = await download(page, 'रिपोर्ट ₹-page-1-converted-by-desk.jpg');
  expect(sniff(first)).toBe('jpeg');
  expect(readHeader(first.slice().buffer, 0)).toMatchObject({ width: 625, height: 833 });
  const px = await decodeJpeg(first.slice().buffer);
  const [r, g, b] = rgbAt(px, 312, 416);
  expect(r).toBeGreaterThan(230);
  expect(Math.max(g, b)).toBeLessThan(30);
  // Outside the square the page is white.
  expect(rgbAt(px, 10, 10).every((v) => v > 245)).toBe(true);
  const [z] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download all as ZIP' }).click()]);
  const entries = unzipSync(new Uint8Array(await readFile((await z.path())!)));
  const second = await decodeJpeg(entries['रिपोर्ट ₹-page-2-converted-by-desk.jpg']!.slice().buffer);
  expect(rgbAt(second, 312, 416)[2]).toBeGreaterThan(230);
  await expectClean(page, w);
});

test('only the pages listed, as PNG at 72 dots per inch', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('doc.pdf', [[1, 0, 0], [0, 1, 0], [0, 0, 1]])]);
  await page.getByLabel('Resolution').selectOption('72');
  await page.getByLabel('Save as').selectOption('png');
  await page.getByLabel(/^Pages/).fill('2');
  await run(page);
  await expect(page.locator('[data-downloads] a')).toHaveText(['Download doc-page-2-converted-by-desk.png'], { timeout: 60_000 });
  const png = await decodePng((await download(page, 'doc-page-2-converted-by-desk.png')).slice().buffer);
  expect([png.width, png.height]).toEqual([300, 400]);
  expect(rgbAt(png, 150, 200)).toEqual([0, 255, 0]);
  await expectClean(page, w);
});

test('scanned pages in fax, JBIG2 and JPEG 2000 format are drawn, not left blank', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await makeScans()) }]);
  await page.getByLabel('Resolution').selectOption('72');
  await page.getByLabel('Save as').selectOption('png');
  await run(page);
  await expect(page.locator('.stamp')).toHaveText('CONVERTED', { timeout: 60_000 });
  const middles = [];
  for (const n of [1, 2, 3]) middles.push(rgbAt(await decodePng((await download(page, `scan-page-${n}-converted-by-desk.png`)).slice().buffer), 150, 200));
  expect(middles[0]).toEqual([0, 0, 0]);
  expect(middles[1]).toEqual([0, 0, 0]);
  expect(middles[2]![0]).toBeGreaterThan(230);
  expect(Math.max(middles[2]![1]!, middles[2]![2]!)).toBeLessThan(30);
  await expectClean(page, w);
});

test('a scan whose decoder does not load gets a plain error, never a blank picture', async ({ page }) => {
  await open(page);
  await page.route(/\/assets\/(jbig2|openjpeg)-[^/]*\.wasm$/, (route) => route.abort());
  await page.locator('[data-file-input]').setInputFiles([{ name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await makeScans()) }]);
  await run(page);
  await expect(page.locator('[data-error]')).toHaveText(/^Something went wrong, and nothing was saved/, { timeout: 60_000 });
  // No expectClean() here: the browser logs the blocked decoder.
});

test('a password-protected PDF gets a plain error', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'secret.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makeLockedPdf()) }]);
  await run(page);
  await expect(page.locator('[data-error]')).toHaveText(/^secret\.pdf is password-protected/, { timeout: 30_000 });
  await expectClean(page, w);
});

test('Hindi and ₹ text drawn with an embedded font shows up on the page picture', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  // A real Devanagari font (Noto Sans Devanagari, OFL-1.1, which also has ₹), embedded the way a PDF maker would.
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(woffToSfnt(new Uint8Array(readFileSync('node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff'))), { subset: true });
  doc.addPage([300, 400]).drawText('वेतन ₹', { x: 40, y: 300, size: 48, font, color: rgb(0, 0, 0) });
  await page.locator('[data-file-input]').setInputFiles([{ name: 'वेतन ₹.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) }]);
  await page.getByLabel('Resolution').selectOption('72');
  await page.getByLabel('Save as').selectOption('png');
  await run(page);
  const png = await decodePng((await download(page, 'वेतन ₹-page-1-converted-by-desk.png')).slice().buffer);
  expect([png.width, png.height]).toEqual([300, 400]);
  // The words sit between 40 and 260 points across and about 300 to 360 points up (40 to 100 pixels from the top).
  let dark = 0;
  for (let y = 30; y < 110; y++) for (let x = 30; x < 280; x++) if (rgbAt(png, x, y).every((v) => v < 100)) dark++;
  expect(dark).toBeGreaterThan(800);
  // Nothing else on the page is drawn.
  let stray = 0;
  for (let y = 150; y < 400; y++) for (let x = 0; x < 300; x++) if (rgbAt(png, x, y).some((v) => v < 245)) stray++;
  expect(stray).toBe(0);
  await expectClean(page, w);
});

test('damaged and fake PDFs get a plain error and no download', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  for (const name of ['truncated.pdf', 'notes.pdf']) {
    const f = hostileFiles().find((x) => x.name === name)!;
    await page.locator('[data-file-input]').setInputFiles([{ name, mimeType: 'application/pdf', buffer: Buffer.from(f.bytes) }]);
    await run(page);
    await expect(page.locator('[data-error]')).toContainText(name, { timeout: 30_000 });
    await expect(page.getByRole('link', { name: /^Download/ })).toHaveCount(0);
    await page.locator('[data-file-list] button').first().click();
  }
  await expectClean(page, w);
});
