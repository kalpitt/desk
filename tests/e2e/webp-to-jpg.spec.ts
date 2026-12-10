import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import { sniff } from '../../src/shell/sniff.ts';
import { readHeader } from '../../src/tools/compress-image/header.ts';
import { codecs, decodeJpeg, initDecoders, rgbAt } from '../support/image-codecs.ts';
import { photo } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

// WebP to JPG in a real browser, against the real headers (CSP with WASM). Downloads are checked in Node:
// real type from the bytes, picture size, and the background colour behind see-through parts. Images are made up (rule 3).

type Upload = { name: string; mimeType: string; buffer: Buffer };

test.beforeAll(initDecoders);

async function webp(name: string, width: number, height: number, alpha = false): Promise<Upload> {
  return { name, mimeType: 'image/webp', buffer: Buffer.from(await codecs.encodeWebp(photo(width, height, alpha), 95)) };
}

async function open(page: Page) {
  await page.goto('/webp-to-jpg');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const choose = (page: Page, files: Upload[]) => page.locator('[data-file-input]').setInputFiles(files);
const run = (page: Page) => page.getByRole('button', { name: 'Convert to JPG' }).click();

async function download(page: Page, name: string): Promise<Uint8Array> {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: `Download ${name}` }).click()]);
  return new Uint8Array(await readFile((await d.path())!));
}

test('converts a batch of WebP images to JPGs of the same size, also as one ZIP', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await choose(page, [await webp('banner.webp', 900, 300), await webp('वेतन ₹ फोटो.webp', 300, 400)]);
  await expect(page.locator('[data-file-list] .file-thumb img')).toHaveCount(2, { timeout: 15_000 });
  await expect(page.locator('[data-slider-value]')).toHaveText('90 %');
  await run(page);
  await expect(page.locator('.stamp')).toHaveText('CONVERTED', { timeout: 60_000 });

  const first = await download(page, 'banner-converted-by-desk.jpg');
  expect(sniff(first)).toBe('jpeg');
  expect(readHeader(first.slice().buffer, 0)).toMatchObject({ kind: 'jpeg', width: 900, height: 300 });

  const [z] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download all as ZIP' }).click()]);
  expect(z.suggestedFilename()).toBe('converted-by-desk.zip');
  const entries = unzipSync(new Uint8Array(await readFile((await z.path())!)));
  expect(Object.keys(entries).sort()).toEqual(['banner-converted-by-desk.jpg', 'वेतन ₹ फोटो-converted-by-desk.jpg']);
  expect(readHeader(entries['वेतन ₹ फोटो-converted-by-desk.jpg']!.slice().buffer, 0)).toMatchObject({ kind: 'jpeg', width: 300, height: 400 });
  await expectClean(page, w);
});

test('see-through parts get the background colour picked', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Background for see-through parts').fill('#003366');
  await choose(page, [await webp('logo.webp', 200, 100, true)]);
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 60_000 });
  const out = await decodeJpeg((await download(page, 'logo-converted-by-desk.jpg')).slice().buffer);
  const [r, g, b] = rgbAt(out, 20, 50);
  expect([Math.abs(r - 0x00), Math.abs(g - 0x33), Math.abs(b - 0x66)].every((d) => d < 6)).toBe(true);
  await expectClean(page, w);
});

test('a damaged WebP is named in the error, and the page still works', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const good = await webp('good.webp', 120, 80);
  await choose(page, [good, { name: 'cut.webp', mimeType: 'image/webp', buffer: good.buffer.subarray(0, 60) }]);
  await run(page);
  await expect(page.locator('[data-error]')).toHaveText(/^cut\.webp/, { timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Convert to JPG' })).toBeEnabled();
  await expectClean(page, w);
});
