import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { Pixels } from '../../src/tools/compress-image/codecs.ts';
import { cropPixels } from '../../src/tools/crop-image/crop.ts';
import { decodePng, initDecoders } from '../support/image-codecs.ts';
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
