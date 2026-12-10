import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import { sniff } from '../../src/shell/sniff.ts';
import { Codecs } from '../../src/tools/compress-image/codecs.ts';
import { readHeader } from '../../src/shell/image-header.ts';
import { makePng } from '../fixtures/hostile.ts';
import { photo, storedPng } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

// Compress image in a real browser, against the real headers (CSP with WASM). The downloads are checked in Node:
// real type from the bytes, picture size from the header, and actually smaller. All images are made up (rule 3).

type Upload = { name: string; mimeType: string; buffer: Buffer };

const wasm = (pkg: string) => new URL(`../../node_modules/${pkg}`, import.meta.url).pathname;
// Test images are made with the same encoders in Node, at a very high quality, like a camera's own JPG.
const codecs = new Codecs(async (path) => WebAssembly.compile(await readFile(path)), {
  jpeg: wasm('@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm'),
  jpegDec: wasm('@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm'),
  webp: wasm('@jsquash/webp/codec/enc/webp_enc.wasm'),
  webpSimd: wasm('@jsquash/webp/codec/enc/webp_enc_simd.wasm'),
  oxipng: wasm('@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm'),
});

async function jpg(name: string, width: number, height: number, quality = 97): Promise<Upload> {
  return { name, mimeType: 'image/jpeg', buffer: Buffer.from(await codecs.encodeJpeg(photo(width, height), quality)) };
}

async function open(page: Page) {
  await page.goto('/compress-image');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const choose = (page: Page, files: Upload[]) => page.locator('[data-file-input]').setInputFiles(files);
const run = (page: Page) => page.getByRole('button', { name: 'Compress images' }).click();

async function download(page: Page, name: string | RegExp): Promise<{ name: string; bytes: Uint8Array }> {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: typeof name === 'string' ? `Download ${name}` : name }).click()]);
  return { name: d.suggestedFilename(), bytes: new Uint8Array(await readFile((await d.path())!)) };
}

const header = (b: Uint8Array) => readHeader(b.slice().buffer, 0);

test('compresses a batch of JPGs: each smaller, same picture size, and all of them in one ZIP', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const a = await jpg('holiday.jpg', 900, 600);
  const b = await jpg('वेतन ₹ फोटो.jpg', 600, 800);
  await choose(page, [a, b]);
  // Each chosen image gets a thumbnail.
  await expect(page.locator('[data-file-list] .file-thumb img')).toHaveCount(2, { timeout: 15_000 });
  await expect(page.locator('[data-slider-value]')).toHaveText('75 %');
  await run(page);

  await expect(page.locator('.stamp')).toHaveText('COMPRESSED', { timeout: 60_000 });
  await expect(page.locator('[data-downloads] .file-size')).toHaveText([/was .*, \d+% smaller$/, /was .*, \d+% smaller$/]);

  const first = await download(page, 'holiday-compressed-by-desk.jpg');
  expect(sniff(first.bytes)).toBe('jpeg');
  expect(header(first.bytes)).toMatchObject({ width: 900, height: 600 });
  expect(first.bytes.byteLength).toBeLessThan(a.buffer.length * 0.6);

  const [z] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download all as ZIP' }).click()]);
  expect(z.suggestedFilename()).toBe('compressed-by-desk.zip');
  const entries = unzipSync(new Uint8Array(await readFile((await z.path())!)));
  expect(Object.keys(entries).sort()).toEqual(['holiday-compressed-by-desk.jpg', 'वेतन ₹ फोटो-compressed-by-desk.jpg']);
  expect(Buffer.from(entries['holiday-compressed-by-desk.jpg']!).equals(Buffer.from(first.bytes))).toBe(true);
  expect(header(entries['वेतन ₹ फोटो-compressed-by-desk.jpg']!)).toMatchObject({ width: 600, height: 800 });
  await expectClean(page, w);
});

test('Size in KB: a big photo comes out under the size asked for', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Compress by').selectOption('size');
  await expect(page.getByLabel('Quality')).toBeHidden();
  await page.getByLabel('Largest size per image').fill('30');
  const big = await jpg('form-photo.jpg', 1600, 1200, 95);
  expect(big.buffer.length).toBeGreaterThan(200_000);
  await choose(page, [big]);
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 90_000 });
  const out = await download(page, 'form-photo-compressed-by-desk.jpg');
  expect(sniff(out.bytes)).toBe('jpeg');
  expect(out.bytes.byteLength).toBeLessThanOrEqual(30_000);
  const h = header(out.bytes);
  expect(h.width / h.height).toBeCloseTo(4 / 3, 1);
  await expect(page.locator('[data-notice]')).toBeHidden();
  await expectClean(page, w);
});

const transparentPng = (): Upload => ({ name: 'screen.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(photo(400, 300, true))) });

test('a PNG stays a PNG of the same size in pixels, only smaller', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const png = transparentPng();
  await choose(page, [png]);
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 60_000 });
  const out = await download(page, 'screen-compressed-by-desk.png');
  expect(sniff(out.bytes)).toBe('png');
  expect(header(out.bytes)).toMatchObject({ width: 400, height: 300 });
  expect(out.bytes.byteLength).toBeLessThan(png.buffer.length);
  await expectClean(page, w);
});

test('PNGs can be saved as WebP instead, keeping their size in pixels', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Save as').selectOption('webp');
  await choose(page, [transparentPng(), { ...transparentPng(), name: 'second.png' }]);
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-downloads] a')).toHaveText(['Download screen-compressed-by-desk.webp', 'Download second-compressed-by-desk.webp']);
  // Checked through the ZIP: Firefox opens a downloaded WebP image in a tab by default, and under Playwright
  // clicking its link never reports a download.
  const [z] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download all as ZIP' }).click()]);
  const entries = unzipSync(new Uint8Array(await readFile((await z.path())!)));
  for (const name of ['screen-compressed-by-desk.webp', 'second-compressed-by-desk.webp']) {
    expect(sniff(entries[name]!)).toBe('webp');
    expect(header(entries[name]!)).toMatchObject({ width: 400, height: 300 });
  }
  await expectClean(page, w);
});

test('Start again, then a second run, gives a fresh download', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await choose(page, [await jpg('one.jpg', 300, 200)]);
  await run(page);
  await download(page, 'one-compressed-by-desk.jpg');
  await page.getByRole('button', { name: 'Start again' }).click();
  await choose(page, [await jpg('two.jpg', 300, 200)]);
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 60_000 });
  const second = await download(page, 'two-compressed-by-desk.jpg');
  expect(header(second.bytes)).toMatchObject({ width: 300, height: 200 });
  await expectClean(page, w);
});

/** Adds an EXIF block that says "turn 90 degrees clockwise to view" (orientation 6), as phones write. */
function withOrientation6(jpeg: Buffer): Buffer {
  const tiff = Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]);
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 0xff]), body]);
  return Buffer.concat([jpeg.subarray(0, 2), app1, jpeg.subarray(2)]);
}

test('a sideways phone photo comes out the right way up, without its EXIF data', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const plain = await jpg('sideways.jpg', 300, 200);
  await choose(page, [{ ...plain, buffer: withOrientation6(plain.buffer) }]);
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 60_000 });
  const out = await download(page, 'sideways-compressed-by-desk.jpg');
  expect(header(out.bytes)).toMatchObject({ width: 200, height: 300 });
  expect(Buffer.from(out.bytes).includes(Buffer.from('Exif', 'latin1'))).toBe(false);
  await expectClean(page, w);
});

test('an image that cannot get smaller comes back unchanged, and says so', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const small = await jpg('small.jpg', 200, 150, 15);
  await choose(page, [small]);
  await page.getByLabel('Quality').fill('95');
  await run(page);
  await expect(page.locator('[data-notice]')).toHaveText('This file could not be made smaller, so you get the original back, unchanged.', { timeout: 60_000 });
  // Still named by the rule, so it never takes the original's place in the Downloads folder.
  const out = await download(page, 'small-compressed-by-desk.jpg');
  expect(Buffer.from(out.bytes).equals(small.buffer)).toBe(true);
  await expectClean(page, w);
});

test('a picture with too many pixels is refused by name, without freezing the page', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await choose(page, [await jpg('fine.jpg', 100, 100), { name: 'giant.png', mimeType: 'image/png', buffer: Buffer.from(makePng(50_000, 50_000)) }]);
  await run(page);
  await expect(page.locator('[data-error]')).toHaveText(/^giant\.png is too complex/, { timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Compress images' })).toBeEnabled();
  await expectClean(page, w);
});

test('a 12-megapixel phone-sized photo compresses on a small memory budget @memory', async ({ page }) => {
  test.setTimeout(180_000);
  const w = await watch(page);
  await open(page);
  const big = await jpg('phone.jpg', 4000, 3000, 95);
  await choose(page, [big]);
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 150_000 });
  const out = await download(page, 'phone-compressed-by-desk.jpg');
  expect(header(out.bytes)).toMatchObject({ width: 4000, height: 3000 });
  expect(out.bytes.byteLength).toBeLessThan(big.buffer.length);
  await expectClean(page, w);
});
