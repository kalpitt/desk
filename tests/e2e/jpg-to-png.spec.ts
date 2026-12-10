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
  await page.goto('/jpg-to-png');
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

const jpg = async (name: string, w: number, h: number, q = 95): Promise<Upload> => ({ name, mimeType: 'image/jpeg', buffer: Buffer.from(await codecs.encodeJpeg(photo(w, h), q)) });

// JPG to PNG in a real browser, against the real headers (CSP with WASM). Images are made up (rule 3).

/** Adds an EXIF block that says "turn 90 degrees clockwise to view" (orientation 6), as phones write. */
function withOrientation6(jpeg: Buffer): Buffer {
  const tiff = Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]);
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 0xff]), body]);
  return Buffer.concat([jpeg.subarray(0, 2), app1, jpeg.subarray(2)]);
}

test('converts JPGs to PNGs of the same size, also as one ZIP', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await choose(page, [await jpg('holiday.jpg', 400, 300), await jpg('परिवार ₹.jpg', 120, 200)]);
  await expect(page.locator('[data-file-list] .file-thumb img')).toHaveCount(2, { timeout: 15_000 });
  await run(page);
  await expect(page.locator('.stamp')).toHaveText('CONVERTED', { timeout: 60_000 });
  const first = await download(page, 'holiday-converted-by-desk.png');
  expect(sniff(first)).toBe('png');
  const px = await decodePng(first.slice().buffer);
  expect([px.width, px.height]).toEqual([400, 300]);
  const z = await zip(page);
  expect(Object.keys(z.entries).sort()).toEqual(['holiday-converted-by-desk.png', 'परिवार ₹-converted-by-desk.png']);
  expect(header(z.entries['परिवार ₹-converted-by-desk.png']!)).toMatchObject({ kind: 'png', width: 120, height: 200 });
  await expectClean(page, w);
});

test('a sideways phone photo comes out the right way up', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const plain = await jpg('sideways.jpg', 300, 200);
  await choose(page, [{ ...plain, buffer: withOrientation6(plain.buffer) }]);
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 60_000 });
  expect(header(await download(page, 'sideways-converted-by-desk.png'))).toMatchObject({ kind: 'png', width: 200, height: 300 });
  await expectClean(page, w);
});
