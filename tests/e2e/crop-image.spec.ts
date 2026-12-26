import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { cropPixels } from '../../src/tools/crop-image/crop.ts';
import { decodePng, difference, initDecoders } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';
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
