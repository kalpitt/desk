import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import { readHeader } from '../../src/shell/image-header.ts';
import { jpegOrientation } from '../../src/tools/jpg-to-pdf/orientation.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { codecs } from '../support/image-codecs.ts';
import { photo } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

// Remove photo metadata in a real browser. The report must name what was found, and the downloads must hold
// none of it. Every photo and EXIF value is made up (rule 3).

const tiff = makeExif({ orientation: 6, make: 'Testcam', model: 'Testcam Z9', date: '2026:03:14 10:22:01', serial: 'SN-000123', lat: [12, 58, 17.76, 'N'], lon: [77, 35, 40.56, 'E'] });

async function upload(name: string) {
  const jpg = await codecs.encodeJpeg(photo(160, 120), 85);
  return { name, mimeType: 'image/jpeg', buffer: Buffer.from(jpegWithMetadata(jpg, tiff)) };
}

async function open(page: Page) {
  await page.goto('/remove-photo-metadata');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const has = (b: Uint8Array, s: string) => Buffer.from(b).includes(Buffer.from(s, 'latin1'));

test('shows the location and camera found, and the cleaned photos hold none of it', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await upload('holiday.jpg'), await upload('परिवार ₹.jpg')]);
  await page.getByRole('button', { name: 'Remove hidden data' }).click();
  await expect(page.locator('.stamp')).toHaveText('CLEANED', { timeout: 30_000 });
  await expect(page.locator('[data-text-output]')).toHaveValue(/holiday\.jpg: removed/);
  const report = await page.locator('[data-text-output]').inputValue();
  expect(report).toContain('holiday.jpg: removed');
  expect(report).toContain('Location where it was taken: 12.97160, 77.59460');
  expect(report).toContain('Camera serial number: SN-000123');
  expect(report).toContain('परिवार ₹.jpg: removed');
  // The point is what was taken out, not file size: no "smaller" wording next to the downloads.
  await expect(page.locator('[data-downloads]')).not.toContainText('smaller');
  await expect(page.locator('[data-downloads] .file-size').first()).toHaveText(/^\d+(\.\d+)? (bytes|KB)$/);

  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download holiday-cleaned-by-desk.jpg' }).click()]);
  const first = new Uint8Array(await readFile((await d.path())!));
  for (const s of ['Testcam', 'SN-000123', '2026:03:14', 'xmpmeta']) expect(has(first, s), s).toBe(false);
  expect(jpegOrientation(first.slice().buffer)).toBe(6);
  expect(readHeader(first.slice().buffer, 0)).toMatchObject({ kind: 'jpeg', width: 160, height: 120 });

  const [z] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download all as ZIP' }).click()]);
  expect(z.suggestedFilename()).toBe('cleaned-by-desk.zip');
  const entries = unzipSync(new Uint8Array(await readFile((await z.path())!)));
  expect(has(entries['परिवार ₹-cleaned-by-desk.jpg']!, 'Testcam')).toBe(false);
  await expectClean(page, w);
});

test('a photo with nothing hidden says so', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const plain = await codecs.encodeJpeg(photo(60, 40), 85);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'plain.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(plain) }]);
  await page.getByRole('button', { name: 'Remove hidden data' }).click();
  await expect(page.locator('[data-text-output]')).toHaveValue('plain.jpg: no hidden data found.', { timeout: 30_000 });
  await expectClean(page, w);
});
