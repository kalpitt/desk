import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import { sniff } from '../../src/shell/sniff.ts';
import { readHeader } from '../../src/tools/compress-image/header.ts';
import { codecs } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

// Resize image in a real browser, against the real headers (CSP with WASM). Downloads are checked in Node:
// real type from the bytes and the picture size from the header. Images are made up (rule 3).

type Upload = { name: string; mimeType: string; buffer: Buffer };

async function open(page: Page) {
  await page.goto('/resize-image');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const choose = (page: Page, files: Upload[]) => page.locator('[data-file-input]').setInputFiles(files);
const run = (page: Page) => page.getByRole('button', { name: 'Resize images' }).click();
const header = (b: Uint8Array) => readHeader(b.slice().buffer, 0);
const jpg = async (name: string, w: number, h: number, q = 92): Promise<Upload> => ({ name, mimeType: 'image/jpeg', buffer: Buffer.from(await codecs.encodeJpeg(photo(w, h), q)) });

async function download(page: Page, name: string): Promise<Uint8Array> {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: `Download ${name}` }).click()]);
  return new Uint8Array(await readFile((await d.path())!));
}

test('fits a batch inside a width and height, keeping each shape, also as one ZIP', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await expect(page.getByLabel('Percentage of the original')).toBeHidden();
  await page.getByLabel('Width').fill('600');
  await page.getByLabel('Height').fill('600');
  await choose(page, [await jpg('wide.jpg', 1200, 800), { name: 'वेतन ₹.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(photo(300, 900, true))) }]);
  await expect(page.locator('[data-file-list] .file-thumb img')).toHaveCount(2, { timeout: 15_000 });
  await run(page);
  await expect(page.locator('.stamp')).toHaveText('RESIZED', { timeout: 60_000 });
  const first = await download(page, 'wide-resized-by-desk.jpg');
  expect(sniff(first)).toBe('jpeg');
  expect(header(first)).toMatchObject({ width: 600, height: 400 });
  const [z] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download all as ZIP' }).click()]);
  expect(z.suggestedFilename()).toBe('resized-by-desk.zip');
  const entries = unzipSync(new Uint8Array(await readFile((await z.path())!)));
  expect(Object.keys(entries).sort()).toEqual(['wide-resized-by-desk.jpg', 'वेतन ₹-resized-by-desk.png']);
  expect(header(entries['वेतन ₹-resized-by-desk.png']!)).toMatchObject({ kind: 'png', width: 200, height: 600 });
  await expectClean(page, w);
});

test('a ready-made 35 × 45 mm photo size, under a size limit in KB', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Resize by').selectOption('preset');
  await expect(page.getByLabel('Width')).toBeHidden();
  await page.getByLabel('Size', { exact: true }).selectOption('photo-35x45');
  await page.getByLabel('File size').selectOption('kb');
  await page.getByLabel('Largest size per image').fill('30');
  await choose(page, [await jpg('me.jpg', 1600, 1200, 95)]);
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 60_000 });
  const out = await download(page, 'me-resized-by-desk.jpg');
  expect(header(out)).toMatchObject({ kind: 'jpeg', width: 413, height: 531 });
  expect(out.byteLength).toBeLessThanOrEqual(30_000);
  await expect(page.locator('[data-notice]')).toBeHidden();
  await expectClean(page, w);
});

test('by percentage', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Resize by').selectOption('percent');
  await page.getByLabel('Percentage of the original').fill('25');
  await choose(page, [await jpg('big.jpg', 1000, 600)]);
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 60_000 });
  expect(header(await download(page, 'big-resized-by-desk.jpg'))).toMatchObject({ width: 250, height: 150 });
  await expectClean(page, w);
});
