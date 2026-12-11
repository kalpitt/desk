import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { cropPixels } from '../../src/tools/crop-image/crop.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { codecs, decodeJpeg, decodePng, difference, initDecoders } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';
import { makePng } from '../fixtures/hostile.ts';
import { expectClean, watch } from './helpers.ts';

// Crop image in a real browser: the box over the picture, the number boxes, shapes, the keyboard, and the browser's
// own decoder (which applies the orientation tag of phone photos). Every picture is made up here (rule 3).

test.beforeAll(initDecoders);

async function open(page: Page) {
  await page.goto('/crop-image');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

async function download(page: Page, name: string): Promise<ArrayBuffer> {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('link', { name: `Download ${name}` }).click({ timeout: 30_000 })]);
  return Uint8Array.from(await readFile((await d.path())!)).buffer;
}

const crop = (page: Page) => page.getByRole('button', { name: 'Crop', exact: true }).click();
const num = (page: Page, label: string) => page.locator('.region-numbers').getByLabel(label);

test('typed pixels crop a PNG exactly', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const src = photo(300, 200);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'shot.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(src)) }]);
  await expect(page.locator('[data-region-stage]')).toBeVisible();
  await expect(page.locator('[data-region-empty]')).toHaveText('Picture size: 300 × 200 pixels.');
  await expect(num(page, 'Width')).toHaveValue('300');
  await num(page, 'Width').fill('120');
  await num(page, 'Height').fill('80');
  await num(page, 'From left').fill('30');
  await num(page, 'From top').fill('40');
  await crop(page);
  const out = await decodePng(await download(page, 'shot-cropped-by-desk.png'));
  expect([out.width, out.height]).toEqual([120, 80]);
  expect(difference(cropPixels(src, 30, 40, 120, 80), out)).toBe(0);
  await expect(page.locator('.stamp')).toHaveText('CROPPED');
  await expectClean(page, w);
});

test('a square aspect ratio fits the largest square, and dragging a corner and the box changes the area', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'wide.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(photo(400, 200))) }]);
  await expect(page.locator('[data-region-stage]')).toBeVisible();
  await page.getByLabel('Aspect ratio').selectOption('1:1');
  await expect(num(page, 'Width')).toHaveValue('200');
  await expect(num(page, 'Height')).toHaveValue('200');
  await expect(num(page, 'From left')).toHaveValue('100');

  // Drag the bottom-right corner up and left by a quarter of the shown picture's height: the square shrinks.
  await page.locator('[data-region-stage]').scrollIntoViewIfNeeded();
  const stage = await page.locator('[data-region-img]').boundingBox();
  const handle = await page.locator('[data-handle="se"]').boundingBox();
  const shrink = stage!.height / 4;
  await page.mouse.move(handle!.x + handle!.width / 2, handle!.y + handle!.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle!.x + handle!.width / 2 - shrink, handle!.y + handle!.height / 2 - shrink, { steps: 5 });
  await page.mouse.up();
  const side = Number(await num(page, 'Width').inputValue());
  expect(side).toBeGreaterThan(140);
  expect(side).toBeLessThan(160);
  await expect(num(page, 'Height')).toHaveValue(String(side));

  // Drag the box itself to the left edge.
  const box = await page.locator('[data-region-box]').boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2 - stage!.width, box!.y + box!.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(num(page, 'From left')).toHaveValue('0');

  await crop(page);
  const out = await decodePng(await download(page, 'wide-cropped-by-desk.png'));
  expect([out.width, out.height]).toEqual([side, side]);
  await expectClean(page, w);
});

test('the keyboard moves and resizes the box', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'k.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(photo(200, 100))) }]);
  await expect(page.locator('[data-region-stage]')).toBeVisible();
  await num(page, 'Width').fill('100');
  await num(page, 'Height').fill('50');
  await page.locator('[data-region-box]').focus();
  // One step is 1% of the longer side: 2 pixels here.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(num(page, 'From left')).toHaveValue('2');
  await expect(num(page, 'From top')).toHaveValue('2');
  await expect(num(page, 'Width')).toHaveValue('102');
  await expectClean(page, w);
});

test('a sideways phone photo is cropped as it is seen, and an untouched box gives the original back', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  // Stored 200 x 100, shown 100 x 200.
  const jpg = jpegWithMetadata(await codecs.encodeJpeg(photo(200, 100), 95), makeExif({ orientation: 6 }), false);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'phone.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpg) }]);
  await expect(page.locator('[data-region-empty]')).toHaveText('Picture size: 100 × 200 pixels.');
  await num(page, 'Height').fill('150');
  await crop(page);
  const out = await decodeJpeg(await download(page, 'phone-cropped-by-desk.jpg'));
  expect([out.width, out.height]).toEqual([100, 150]);

  await page.getByRole('button', { name: 'Start again' }).click();
  await page.locator('[data-file-input]').setInputFiles([{ name: 'same.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(photo(50, 40))) }]);
  await expect(page.locator('[data-region-stage]')).toBeVisible();
  await crop(page);
  await expect(page.locator('[data-notice]')).toHaveText(/^The box covers the whole picture/, { timeout: 30_000 });
  await expectClean(page, w);
});

test('the box sits exactly over the area it stands for', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(photo(400, 200))) }]);
  await expect(page.locator('[data-region-stage]')).toBeVisible();
  await num(page, 'Width').fill('200');
  await num(page, 'From left').fill('100');
  const img = (await page.locator('[data-region-img]').boundingBox())!;
  const stage = (await page.locator('[data-region-stage]').boundingBox())!;
  const box = (await page.locator('[data-region-box]').boundingBox())!;
  expect(Math.abs(stage.width - img.width)).toBeLessThan(1);
  expect(Math.abs(box.x - (img.x + img.width / 4))).toBeLessThan(1.5);
  expect(Math.abs(box.width - img.width / 2)).toBeLessThan(1.5);
  await expectClean(page, w);
});

test('a picture past the pixel limit is never drawn on the page, and cropping it gets a plain message', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  // A PNG whose header says 50,000 by 50,000 pixels (2.5 billion): the page must not try to decode it.
  await page.locator('[data-file-input]').setInputFiles([{ name: 'huge.png', mimeType: 'image/png', buffer: Buffer.from(makePng(50_000, 50_000)) }]);
  await expect(page.locator('[data-region-empty]')).toHaveText(/too big or too damaged to show here/);
  await expect(page.locator('[data-region-stage]')).toBeHidden();
  expect(await page.locator('[data-region-img]').getAttribute('src')).toBeNull();
  await crop(page);
  await expect(page.locator('[data-error]')).toContainText('too complex', { timeout: 30_000 });
  await expectClean(page, w);
});
