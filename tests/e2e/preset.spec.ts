import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { sniff } from '../../src/shell/sniff.ts';
import { Codecs } from '../../src/tools/compress-image/codecs.ts';
import { photo } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

// Options set by the address (src/shell/preset.ts): a link opens a tool ready for one job, such as a photo under
// 20 KB for an exam form, and the file that comes out really meets it. All photos are made up (rule 3).

const wasm = (pkg: string) => new URL(`../../node_modules/${pkg}`, import.meta.url).pathname;
const codecs = new Codecs(async (path) => WebAssembly.compile(await readFile(path)), {
  jpeg: wasm('@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm'),
  jpegDec: wasm('@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm'),
  webp: wasm('@jsquash/webp/codec/enc/webp_enc.wasm'),
  webpSimd: wasm('@jsquash/webp/codec/enc/webp_enc_simd.wasm'),
  oxipng: wasm('@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm'),
});

async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

async function runAndDownload(page: Page, button: string): Promise<Uint8Array> {
  await page.getByRole('button', { name: button }).click();
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 90_000 });
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /^Download / }).first().click()]);
  return new Uint8Array(await readFile((await d.path())!));
}

// Big enough that it must lose pixels as well as quality to reach 20 KB, small enough to be quick on a slow runner.
const bigPhoto = async () => Buffer.from(await codecs.encodeJpeg(photo(2000, 2500), 95));

test('Compress image set to 20 KB by the address: a big phone photo comes out under 20,000 bytes', async ({ page }) => {
  test.setTimeout(120_000);
  const w = await watch(page);
  await open(page, '/compress-image?mode=size&targetKb=20&allowShrink=1&format=jpeg');
  await expect(page.getByLabel('Compress by')).toHaveValue('size');
  await expect(page.getByLabel('Largest size per image')).toBeVisible();
  await expect(page.getByLabel('Largest size per image')).toHaveValue('20');
  await expect(page.getByLabel('Make the picture smaller in pixels if needed')).toBeChecked();
  await expect(page.getByLabel('Save as')).toHaveValue('jpeg');
  await expect(page.getByLabel('Quality')).toBeHidden();

  const big = await bigPhoto();
  expect(big.length).toBeGreaterThan(300_000);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'फोटो ₹.jpg', mimeType: 'image/jpeg', buffer: big }]);
  const out = await runAndDownload(page, 'Compress images');
  expect(sniff(out)).toBe('jpeg');
  expect(out.byteLength).toBeLessThanOrEqual(20_000);
  // The best quality that fits, not far under the limit.
  expect(out.byteLength).toBeGreaterThan(10_000);
  await expectClean(page, w);
});
