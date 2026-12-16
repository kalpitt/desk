import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { Pixels } from '../../src/tools/compress-image/codecs.ts';
import { cropPixels } from '../../src/tools/crop-image/crop.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { codecs, decodeJpeg, decodePng, initDecoders } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

// Blur or pixelate part of an image in a real browser: the box, the three ways to hide, the browser's own decoder
// (sideways phone photos) and the saved file. Every picture is made up here (rule 3).

test.beforeAll(initDecoders);

async function open(page: Page) {
  await page.goto('/blur-image');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

async function download(page: Page, name: string): Promise<ArrayBuffer> {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('link', { name: `Download ${name}` }).click({ timeout: 30_000 })]);
  return Uint8Array.from(await readFile((await d.path())!)).buffer;
}

const hide = (page: Page) => page.getByRole('button', { name: 'Hide area' }).click();
const num = (page: Page, label: string) => page.locator('.region-numbers').getByLabel(label);

async function setBox(page: Page, x: number, y: number, w: number, h: number) {
  await num(page, 'Width').fill(String(w));
  await num(page, 'Height').fill(String(h));
  await num(page, 'From left').fill(String(x));
  await num(page, 'From top').fill(String(y));
}

test('a black box covers exactly the typed area of a PNG, and every other pixel stays the same', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const src = photo(300, 200);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'खाता ₹.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(src)) }]);
  await expect(page.locator('[data-region-empty]')).toHaveText('Picture size: 300 × 200 pixels.');
  await setBox(page, 40, 50, 120, 30);
  await page.getByLabel('How to hide it').selectOption('black');
  await hide(page);
  await expect(page.locator('.stamp')).toHaveText('HIDDEN', { timeout: 30_000 });
  const out = (await decodePng(await download(page, 'खाता ₹-hidden-by-desk.png'))) as unknown as Pixels;
  expect(cropPixels(out, 40, 50, 120, 30).data.every((v, k) => v === (k % 4 === 3 ? 255 : 0))).toBe(true);
  // Rows above and below the box, and columns beside it, are unchanged.
  expect(cropPixels(out, 0, 0, 300, 50).data).toEqual(cropPixels(src, 0, 0, 300, 50).data);
  expect(cropPixels(out, 0, 80, 300, 120).data).toEqual(cropPixels(src, 0, 80, 300, 120).data);
  expect(cropPixels(out, 160, 50, 140, 30).data).toEqual(cropPixels(src, 160, 50, 140, 30).data);
  await expectClean(page, w);
});

test('a sideways phone photo is pixelated where it is seen, and its photo details are gone', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  // Stored 200 x 100, shown 100 x 200, with camera and place details.
  const tiff = makeExif({ orientation: 6, make: 'Testcam', serial: 'SN-0001', lat: [12, 58, 1, 'N'], lon: [77, 35, 2, 'E'] });
  const jpg = jpegWithMetadata(await codecs.encodeJpeg(photo(200, 100), 95), tiff);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'phone.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpg) }]);
  await expect(page.locator('[data-region-empty]')).toHaveText('Picture size: 100 × 200 pixels.');
  await page.getByLabel('How to hide it').selectOption('pixelate');
  await setBox(page, 10, 20, 80, 80);
  await hide(page);
  const bytes = await download(page, 'phone-hidden-by-desk.jpg');
  const text = new TextDecoder('latin1').decode(new Uint8Array(bytes));
  for (const s of ['Exif', 'Testcam', 'SN-0001', 'xmpmeta']) expect(text, s).not.toContain(s);
  const out = await decodeJpeg(bytes);
  expect([out.width, out.height]).toEqual([100, 200]);
  // Blocks are 16 pixels (80 / 5): inside one block, away from JPEG's block edges, the colour is flat.
  const flat = cropPixels(out as unknown as Pixels, 14, 24, 8, 8).data;
  let spread = 0;
  for (let c = 0; c < 3; c++) {
    const vals = flat.filter((_, k) => k % 4 === c);
    spread = Math.max(spread, Math.max(...vals) - Math.min(...vals));
  }
  expect(spread).toBeLessThan(12);
  await expectClean(page, w);
});

/** One-pixel black and white stripes: as much detail as a picture can have. */
function stripes(width: number, height: number): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const v = i % 2 === 0 ? 0 : 255;
    data.set([v, v, v, 255], i * 4);
  }
  return { data, width, height };
}

test('blur turns fine detail inside the box into flat grey, and every pixel outside stays the same', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const src = stripes(161, 100);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'stripes.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(src)) }]);
  await expect(page.locator('[data-region-empty]')).toHaveText('Picture size: 161 × 100 pixels.');
  await page.getByLabel('How to hide it').selectOption('blur');
  await setBox(page, 40, 30, 60, 40);
  await hide(page);
  await expect(page.locator('.stamp')).toHaveText('HIDDEN', { timeout: 30_000 });
  const out = (await decodePng(await download(page, 'stripes-hidden-by-desk.png'))) as unknown as Pixels;
  expect([out.width, out.height]).toEqual([161, 100]);
  expect(cropPixels(out, 0, 0, 161, 30).data).toEqual(cropPixels(src, 0, 0, 161, 30).data);
  expect(cropPixels(out, 0, 70, 161, 30).data).toEqual(cropPixels(src, 0, 70, 161, 30).data);
  expect(cropPixels(out, 100, 30, 61, 40).data).toEqual(cropPixels(src, 100, 30, 61, 40).data);
  // The middle of the box was black and white stripes; blurred, neighbouring pixels are nearly the same grey.
  const mid = cropPixels(out, 55, 40, 30, 20).data;
  let jump = 0;
  for (let k = 4; k < mid.length; k += 4) jump = Math.max(jump, Math.abs(mid[k]! - mid[k - 4]!));
  expect(jump).toBeLessThan(20);
  expect(mid[0]).toBeGreaterThan(80);
  expect(mid[0]).toBeLessThan(180);
  await expectClean(page, w);
});

test('an untouched box covering the whole picture gets a plain error and no download', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'face.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(photo(60, 40))) }]);
  await expect(page.locator('[data-region-stage]')).toBeVisible();
  await hide(page);
  await expect(page.locator('[data-error]')).toHaveText('Move or resize the box over the part to hide first. Right now it covers the whole picture.', { timeout: 30_000 });
  await expect(page.getByRole('link', { name: /^Download/ })).toHaveCount(0);
  await expectClean(page, w);
});
