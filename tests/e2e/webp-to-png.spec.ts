import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import { sniff } from '../../src/shell/sniff.ts';
import { readHeader } from '../../src/tools/compress-image/header.ts';
import { codecs, decodePng, initDecoders } from '../support/image-codecs.ts';
import { photo } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

type Upload = { name: string; mimeType: string; buffer: Buffer };

test.beforeAll(initDecoders);

async function open(page: Page) {
  await page.goto('/webp-to-png');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const choose = (page: Page, files: Upload[]) => page.locator('[data-file-input]').setInputFiles(files);
const run = (page: Page) => page.getByRole('button', { name: 'Convert to PNG' }).click();
const header = (b: Uint8Array) => readHeader(b.slice().buffer, 0);

async function download(page: Page, name: string): Promise<Uint8Array> {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: `Download ${name}` }).click()]);
  return new Uint8Array(await readFile((await d.path())!));
}

async function zip(page: Page): Promise<{ name: string; entries: Record<string, Uint8Array> }> {
  const [z] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download all as ZIP' }).click()]);
  return { name: z.suggestedFilename(), entries: unzipSync(new Uint8Array(await readFile((await z.path())!))) };
}

const webp = async (name: string, w: number, h: number, alpha = false): Promise<Upload> => ({ name, mimeType: 'image/webp', buffer: Buffer.from(await codecs.encodeWebp(photo(w, h, alpha), 90)) });
const jpg = async (name: string, w: number, h: number, q = 95): Promise<Upload> => ({ name, mimeType: 'image/jpeg', buffer: Buffer.from(await codecs.encodeJpeg(photo(w, h), q)) });

// WebP to PNG in a real browser, against the real headers (CSP with WASM). Images are made up (rule 3).

test('converts WebP images to PNGs that keep transparency, also as one ZIP', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await choose(page, [await webp('sticker.webp', 240, 120, true), await webp('वेतन ₹ फोटो.webp', 100, 150)]);
  await expect(page.locator('[data-file-list] .file-thumb img')).toHaveCount(2, { timeout: 15_000 });
  await run(page);
  await expect(page.locator('.stamp')).toHaveText('CONVERTED', { timeout: 60_000 });
  const first = await download(page, 'sticker-converted-by-desk.png');
  expect(sniff(first)).toBe('png');
  const px = await decodePng(first.slice().buffer);
  expect([px.width, px.height]).toEqual([240, 120]);
  expect(px.data[(60 * 240 + 10) * 4 + 3]).toBe(0);
  expect(px.data[(60 * 240 + 200) * 4 + 3]).toBe(255);
  const z = await zip(page);
  expect(z.name).toBe('converted-by-desk.zip');
  expect(Object.keys(z.entries).sort()).toEqual(['sticker-converted-by-desk.png', 'वेतन ₹ फोटो-converted-by-desk.png']);
  expect(header(z.entries['वेतन ₹ फोटो-converted-by-desk.png']!)).toMatchObject({ kind: 'png', width: 100, height: 150 });
  await expectClean(page, w);
});

test('a file that is not a WebP is refused by name', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await choose(page, [await jpg('photo.jpg', 50, 50)]);
  await run(page);
  await expect(page.locator('[data-error]')).toHaveText(/^photo\.jpg is not a WebP/, { timeout: 15_000 });
  await expectClean(page, w);
});
