import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import { sniff } from '../../src/shell/sniff.ts';
import { Codecs } from '../../src/tools/compress-image/codecs.ts';
import { readHeader } from '../../src/shell/image-header.ts';
import { photo } from '../support/images.ts';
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
