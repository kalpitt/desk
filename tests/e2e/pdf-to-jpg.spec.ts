import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, rgb } from '@cantoo/pdf-lib';
import { unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import { sniff } from '../../src/shell/sniff.ts';
import { readHeader } from '../../src/tools/compress-image/header.ts';
import { makeLockedPdf } from '../fixtures/hostile.ts';
import { decodeJpeg, decodePng, initDecoders, rgbAt } from '../support/image-codecs.ts';
import { expectClean, watch } from './helpers.ts';

// PDF to JPG in a real browser (pdf.js draws the pages under the real CSP). Downloads are decoded in Node:
// size in pixels for the resolution, and the colour drawn on each page. Every file is made up here (rule 3).

test.beforeAll(initDecoders);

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

test('a password-protected PDF gets a plain error', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'secret.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makeLockedPdf()) }]);
  await run(page);
  await expect(page.locator('[data-error]')).toHaveText(/^secret\.pdf is password-protected/, { timeout: 30_000 });
  await expectClean(page, w);
});
