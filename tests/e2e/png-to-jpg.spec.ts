import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import { sniff } from '../../src/shell/sniff.ts';
import { readHeader } from '../../src/tools/compress-image/header.ts';
import { codecs, decodeJpeg, initDecoders, rgbAt } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

type Upload = { name: string; mimeType: string; buffer: Buffer };

test.beforeAll(initDecoders);

async function open(page: Page) {
  await page.goto('/png-to-jpg');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const choose = (page: Page, files: Upload[]) => page.locator('[data-file-input]').setInputFiles(files);
const run = (page: Page) => page.getByRole('button', { name: 'Convert to JPG' }).click();
const header = (b: Uint8Array) => readHeader(b.slice().buffer, 0);

async function download(page: Page, name: string): Promise<Uint8Array> {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: `Download ${name}` }).click()]);
  return new Uint8Array(await readFile((await d.path())!));
}

async function zip(page: Page): Promise<{ name: string; entries: Record<string, Uint8Array> }> {
  const [z] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download all as ZIP' }).click()]);
  return { name: z.suggestedFilename(), entries: unzipSync(new Uint8Array(await readFile((await z.path())!))) };
}

const png = (name: string, w: number, h: number, alpha = false): Upload => ({ name, mimeType: 'image/png', buffer: Buffer.from(storedPng(photo(w, h, alpha))) });

// PNG to JPG in a real browser, against the real headers (CSP with WASM). Images are made up (rule 3).

test('converts PNGs to much smaller JPGs of the same size, also as one ZIP', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const a = png('screenshot.png', 600, 400);
  await choose(page, [a, png('स्क्रीन ₹.png', 300, 300)]);
  await expect(page.locator('[data-file-list] .file-thumb img')).toHaveCount(2, { timeout: 15_000 });
  await run(page);
  await expect(page.locator('.stamp')).toHaveText('CONVERTED', { timeout: 60_000 });
  await expect(page.locator('[data-downloads] .file-size').first()).toHaveText(/was .*, \d+% smaller$/);
  const first = await download(page, 'screenshot-converted-by-desk.jpg');
  expect(sniff(first)).toBe('jpeg');
  expect(header(first)).toMatchObject({ width: 600, height: 400 });
  expect(first.byteLength).toBeLessThan(a.buffer.length / 4);
  const z = await zip(page);
  expect(Object.keys(z.entries).sort()).toEqual(['screenshot-converted-by-desk.jpg', 'स्क्रीन ₹-converted-by-desk.jpg']);
  await expectClean(page, w);
});

test('transparent parts get the colour picked', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Colour behind transparent parts').fill('#000000');
  await choose(page, [png('logo.png', 200, 100, true)]);
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 60_000 });
  const out = await decodeJpeg((await download(page, 'logo-converted-by-desk.jpg')).slice().buffer);
  expect(rgbAt(out, 20, 50).every((v) => v < 6)).toBe(true);
  await expectClean(page, w);
});
