import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { readHeader } from '../../src/shell/image-header.ts';
import { jpegOrientation } from '../../src/tools/jpg-to-pdf/orientation.ts';
import { turnPixels } from '../../src/tools/rotate-image/orient.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { codecs, decodePng, difference, initDecoders } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

// Rotate and flip image in a real browser, with the browser's own decoder (which applies EXIF orientation).
// Every picture is made up here (rule 3).

test.beforeAll(initDecoders);

async function open(page: Page) {
  await page.goto('/rotate-image');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

async function download(page: Page, name: string): Promise<ArrayBuffer> {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('link', { name: `Download ${name}` }).click({ timeout: 30_000 })]);
  const b = await readFile((await d.path())!);
  return Uint8Array.from(b).buffer;
}

const sideways = async () => jpegWithMetadata(await codecs.encodeJpeg(photo(64, 48), 85), makeExif({ orientation: 6, make: 'Testcam' }));

test('a JPG keeps full quality: only its turn setting changes', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'phone.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(await sideways()) }]);
  await page.getByRole('button', { name: 'Rotate', exact: true }).click();
  await expect(page.locator('[data-notice]')).toHaveText(/^JPG photos were turned by changing their turn setting/, { timeout: 30_000 });
  // The size stays the same on purpose, and the page must not call the turned photo "unchanged".
  await expect(page.locator('[data-tool-shell]')).not.toContainText('unchanged');
  await expect(page.locator('[data-tool-shell]')).not.toContainText('could not be made smaller');
  const out = await download(page, 'phone-rotated-by-desk.jpg');
  expect(jpegOrientation(out)).toBe(3);
  expect(out.byteLength).toBe((await sideways()).length);
  await expectClean(page, w);
});

test('fixing a sideways photo turns its pixels upright, and a PNG mirrors exactly', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'phone.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(await sideways()) }]);
  await page.getByLabel('Turn').selectOption('upright');
  await page.getByRole('button', { name: 'Rotate', exact: true }).click();
  const out = await download(page, 'phone-rotated-by-desk.jpg');
  expect(jpegOrientation(out)).toBe(1);
  expect(readHeader(out, 0)).toMatchObject({ kind: 'jpeg', width: 48, height: 64 });

  await page.getByRole('button', { name: 'Start again' }).click();
  // Opaque: the browser's canvas rounds partly see-through pixels, so only opaque ones are exact.
  const px = photo(40, 30);
  await page.locator('[data-file-input]').setInputFiles([{ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(px)) }]);
  await page.getByLabel('Turn').selectOption('mirror');
  await page.getByRole('button', { name: 'Rotate', exact: true }).click();
  const png = await decodePng(await download(page, 'logo-rotated-by-desk.png'));
  expect(difference(turnPixels(px, 'mirror'), png)).toBe(0);
  await expectClean(page, w);
});
