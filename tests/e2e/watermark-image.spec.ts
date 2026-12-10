import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { makePng } from '../fixtures/hostile.ts';
import { decodePng, initDecoders, rgbAt } from '../support/image-codecs.ts';
import { storedPng } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

// Add watermark to image in a real browser: fonts load from this site under the real CSP, and the marked picture is
// decoded in Node to see where pixels changed. Every picture is made up here (rule 3).

test.beforeAll(initDecoders);

function plain(width: number, height: number, [r, g, b]: [number, number, number]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set([r, g, b, 255], i);
  return { data, width, height };
}

const png = (name: string, px: ReturnType<typeof plain>) => ({ name, mimeType: 'image/png', buffer: Buffer.from(storedPng(px)) });

async function open(page: Page) {
  await page.goto('/watermark-image');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

async function download(page: Page, name: string) {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('link', { name: `Download ${name}` }).click({ timeout: 30_000 })]);
  return decodePng(Uint8Array.from(await readFile((await d.path())!)).buffer);
}

/** Share of pixels in a w x h box at (x0, y0) that differ from the plain grey. */
function changed(img: { data: ArrayLike<number>; width: number }, x0: number, y0: number, w: number, h: number): number {
  let n = 0;
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (rgbAt(img, x, y).some((v) => v !== 128)) n++;
  return n / (w * h);
}

test('Hindi text repeated across the picture marks every part of it', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([png('aadhaar-copy.png', plain(400, 300, [128, 128, 128]))]);
  await page.getByLabel('Text', { exact: true }).fill('केवल सत्यापन हेतु ₹');
  await page.getByRole('button', { name: 'Add watermark' }).click();
  const img = await download(page, 'aadhaar-copy-marked-by-desk.png');
  expect([img.width, img.height]).toEqual([400, 300]);
  for (const [x, y] of [[0, 0], [200, 0], [0, 150], [200, 150]] as const) expect(changed(img, x, y, 200, 150), `${x},${y}`).toBeGreaterThan(0.02);
  await expectClean(page, w);
});

test('a logo goes in the chosen corner only, and no logo gets a plain message', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([png('photo.png', plain(400, 300, [128, 128, 128]))]);
  await page.getByLabel('Watermark', { exact: true }).selectOption('logo');
  await page.getByRole('button', { name: 'Add watermark' }).click();
  await expect(page.locator('[data-error]')).toHaveText(/^Choose a logo first/, { timeout: 30_000 });

  await page.getByLabel('Logo').setInputFiles([png('logo.png', plain(50, 50, [200, 0, 0]))]);
  await page.getByLabel('Where').selectOption('bottom-right');
  await page.getByLabel('How solid').fill('100');
  await page.getByLabel('Width, as a share of the picture').fill('20');
  await page.getByRole('button', { name: 'Add watermark' }).click();
  const img = await download(page, 'photo-marked-by-desk.png');
  // 20% of 400 = 80 px wide, 9 px from the edges (3% of 300).
  expect(rgbAt(img, 400 - 9 - 40, 300 - 9 - 40)).toEqual([200, 0, 0]);
  expect(changed(img, 0, 0, 300, 200)).toBe(0);
  await expectClean(page, w);
});

test('a logo that claims 50,000 x 50,000 pixels is refused before it is decoded', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([png('photo.png', plain(400, 300, [128, 128, 128]))]);
  await page.getByLabel('Watermark', { exact: true }).selectOption('logo');
  await page.getByLabel('Logo').setInputFiles([{ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(makePng(50_000, 50_000)) }]);
  await page.getByRole('button', { name: 'Add watermark' }).click();
  await expect(page.locator('[data-error]')).toHaveText(/^Choose a logo first/, { timeout: 30_000 });
  await expectClean(page, w);
});
