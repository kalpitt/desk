import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { jpegOrientation } from '../../src/shell/jpeg-orientation.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { codecs, initDecoders } from '../support/image-codecs.ts';
import { photo } from '../support/images.ts';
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
