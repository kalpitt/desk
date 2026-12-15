import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { hostileFiles, makePng } from '../fixtures/hostile.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { codecs, decodeJpeg, decodePng, decodeWebp, initDecoders, rgbAt } from '../support/image-codecs.ts';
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

/** Share of pixels in a w x h box at (x0, y0) more than 40 away from the plain grey (JPG and WebP are lossy). */
function marked(img: { data: ArrayLike<number>; width: number }, x0: number, y0: number, w: number, h: number): number {
  let n = 0;
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (rgbAt(img, x, y).some((v) => Math.abs(v - 128) > 40)) n++;
  return n / (w * h);
}

test('a sideways phone JPG and a WebP are marked upright, keep their formats, and lose the photo details', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  // Stored 400 x 200, shown 200 x 400, with camera and place details.
  const tiff = makeExif({ orientation: 6, make: 'Testcam', serial: 'SN-0001', lat: [12, 58, 1, 'N'], lon: [77, 35, 2, 'E'] });
  const jpg = jpegWithMetadata(await codecs.encodeJpeg(plain(400, 200, [128, 128, 128]), 95), tiff);
  const webp = await codecs.encodeWebp(plain(300, 200, [128, 128, 128]), 90, false);
  await page.locator('[data-file-input]').setInputFiles([
    { name: 'phone.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpg) },
    { name: 'web.webp', mimeType: 'image/webp', buffer: Buffer.from(webp) },
  ]);
  await page.getByLabel('Text', { exact: true }).fill('COPY ₹');
  await page.getByLabel('How solid').fill('100');
  await page.getByRole('button', { name: 'Add watermark' }).click();
  // Firefox opens a downloaded WebP in a tab instead of saving it, so both files are read from the ZIP.
  const [z] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('button', { name: 'Download all as ZIP' }).click({ timeout: 30_000 })]);
  const entries = unzipSync(new Uint8Array(await readFile((await z.path())!)));
  const outJpg = entries['phone-marked-by-desk.jpg']!;
  const text = new TextDecoder('latin1').decode(outJpg);
  for (const s of ['Exif', 'Testcam', 'SN-0001']) expect(text, s).not.toContain(s);
  const a = await decodeJpeg(outJpg.slice().buffer);
  expect([a.width, a.height]).toEqual([200, 400]);
  for (const [x, y] of [[0, 0], [100, 0], [0, 200], [100, 200]] as const) expect(marked(a, x, y, 100, 200), `jpg ${x},${y}`).toBeGreaterThan(0.01);
  const b = await decodeWebp(entries['web-marked-by-desk.webp']!.slice().buffer);
  expect([b.width, b.height]).toEqual([300, 200]);
  for (const [x, y] of [[0, 0], [150, 0], [0, 100], [150, 100]] as const) expect(marked(b, x, y, 150, 100), `webp ${x},${y}`).toBeGreaterThan(0.01);
  await expectClean(page, w);
});

test('a picture that claims 50,000 x 50,000 pixels is refused before it is decoded', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const huge = hostileFiles().find((f) => f.name === 'huge.png')!;
  await page.locator('[data-file-input]').setInputFiles([{ name: huge.name, mimeType: 'image/png', buffer: Buffer.from(huge.bytes) }]);
  await page.getByLabel('Text', { exact: true }).fill('COPY');
  await page.getByRole('button', { name: 'Add watermark' }).click();
  await expect(page.locator('[data-error]')).toContainText('huge.png is too complex', { timeout: 30_000 });
  await expect(page.getByRole('link', { name: /^Download/ })).toHaveCount(0);
  await expectClean(page, w);
});

test('a sideways phone photo used as a logo is placed upright, not squashed', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([png('photo.png', plain(400, 300, [128, 128, 128]))]);
  await page.getByLabel('Watermark', { exact: true }).selectOption('logo');
  // Stored 100 x 50 with orientation 6, so the logo is seen 50 wide and 100 tall.
  const logo = jpegWithMetadata(await codecs.encodeJpeg(plain(100, 50, [220, 0, 0]), 95), makeExif({ orientation: 6 }));
  await page.getByLabel('Logo').setInputFiles([{ name: 'logo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(logo) }]);
  await page.getByLabel('Where').selectOption('bottom-right');
  await page.getByLabel('How solid').fill('100');
  await page.getByLabel('Width, as a share of the picture').fill('20');
  await page.getByRole('button', { name: 'Add watermark' }).click();
  const img = await download(page, 'photo-marked-by-desk.png');
  // 80 px wide and 160 tall, 9 px from the edges: red well above where an 80 x 40 squashed logo would end.
  const [r, g, b] = rgbAt(img, 400 - 9 - 40, 300 - 9 - 130);
  expect(r).toBeGreaterThan(180);
  expect(Math.max(g, b)).toBeLessThan(60);
  expect(rgbAt(img, 400 - 9 - 40, 300 - 9 - 175)).toEqual([128, 128, 128]);
  await expectClean(page, w);
});
