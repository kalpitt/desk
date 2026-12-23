import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import { sniff } from '../../src/shell/sniff.ts';
import { readHeader } from '../../src/shell/image-header.ts';
import { codecs, decodeWebp, initDecoders } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

type Upload = { name: string; mimeType: string; buffer: Buffer };

test.beforeAll(initDecoders);

async function open(page: Page) {
  await page.goto('/convert-to-webp');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const choose = (page: Page, files: Upload[]) => page.locator('[data-file-input]').setInputFiles(files);
const run = (page: Page) => page.getByRole('button', { name: 'Convert to WebP' }).click();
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
const png = (name: string, w: number, h: number, alpha = false): Upload => ({ name, mimeType: 'image/png', buffer: Buffer.from(storedPng(photo(w, h, alpha))) });

// Convert to WebP in a real browser, against the real headers (CSP with WASM). Images are made up (rule 3).
// WebP files are checked through the ZIP: Firefox under Playwright opens a WebP link in a tab instead of downloading it.

test('converts JPG and PNG images to smaller WebP files and shows the saving', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await expect(page.locator('[data-slider-value]')).toHaveText('80 %');
  const heroJpg = await jpg('hero.jpg', 800, 500, 97);
  await choose(page, [heroJpg, png('logo ₹.png', 200, 100, true)]);
  await expect(page.locator('[data-file-list] .file-thumb img')).toHaveCount(2, { timeout: 15_000 });
  await run(page);
  await expect(page.locator('.stamp')).toHaveText('CONVERTED', { timeout: 60_000 });
  await expect(page.locator('[data-downloads] .file-size')).toHaveText([/was .*, \d+% smaller$/, /was .*, \d+% smaller$/]);
  await expect(page.locator('[data-downloads] a')).toHaveText(['Download hero-converted-by-desk.webp', 'Download logo ₹-converted-by-desk.webp']);
  const z = await zip(page);
  expect(z.name).toBe('converted-by-desk.zip');
  const hero = z.entries['hero-converted-by-desk.webp']!;
  expect(sniff(hero)).toBe('webp');
  expect(header(hero)).toMatchObject({ width: 800, height: 500 });
  expect(hero.byteLength).toBeLessThan(heroJpg.buffer.length);
  const logo = await decodeWebp(z.entries['logo ₹-converted-by-desk.webp']!.slice().buffer);
  expect(logo.data[(50 * 200 + 10) * 4 + 3]).toBe(0);
  await expectClean(page, w);
});
