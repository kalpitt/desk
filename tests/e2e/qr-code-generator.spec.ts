import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { readQr } from '../support/qr.ts';
import { expectClean, watch } from './helpers.ts';

// QR code generator in a real browser: the downloaded PNG scans back to the exact text, for a link and for Wi-Fi.

test('makes a PNG and an SVG that scan back to the text, and a Wi-Fi code', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/qr-code-generator');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  const box = page.getByLabel('Link or text (for Wi-Fi: the network name; for a contact: the name)');
  await box.fill('https://example.com/menu?table=4 ₹');
  const pngLink = page.getByRole('link', { name: 'Download created-by-desk.png' });
  await expect(pngLink).toBeVisible();
  await expect(page.getByRole('link', { name: 'Download created-by-desk.svg' })).toBeVisible();
  await expect(page.locator('[data-downloads] img.result-preview')).toHaveCount(1);
  const [d] = await Promise.all([page.waitForEvent('download'), pngLink.click()]);
  expect(await readQr(new Uint8Array(await readFile((await d.path())!)))).toEqual(['https://example.com/menu?table=4 ₹']);

  await page.getByLabel('Code for').selectOption('wifi');
  await box.fill('Home Net');
  await page.getByLabel('Wi-Fi password').fill('made-up-pass');
  // Each change redraws the code and replaces the download link. Clicking a link that is being replaced could give no
  // download at all (WebKit), so wait until the result is the finished Wi-Fi code: 38 bytes, the length of the text below.
  await expect(page.locator('[data-metrics]')).toContainText('Bytes stored38');
  const [d2] = await Promise.all([page.waitForEvent('download'), pngLink.click()]);
  expect(await readQr(new Uint8Array(await readFile((await d2.path())!)))).toEqual(['WIFI:T:WPA;S:Home Net;P:made-up-pass;;']);
  await expectClean(page, w);
});

test('text that no QR code can hold gets a plain message', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/qr-code-generator');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await page.getByLabel('Error correction').selectOption('H');
  await page.getByLabel('Link or text (for Wi-Fi: the network name; for a contact: the name)').fill('x'.repeat(2000));
  await expect(page.locator('[data-error]')).toHaveText('That is more than one QR code can hold. Shorten it, or pick a lower error correction level.');
  await expectClean(page, w);
});
