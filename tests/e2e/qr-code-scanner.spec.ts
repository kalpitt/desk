import { expect, test } from '@playwright/test';
import { makeGrid, toPng } from '../../src/tools/qr-code-generator/qr.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { photo, storedPng } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

// QR code scanner in a real browser: codes made by the generator are read back exactly; links are shown, not opened.

const qrPng = (text: string) => Buffer.from(toPng(makeGrid(text, 'M'), 8));

test('reads codes from pictures, names a link without opening it, and says when there is none', async ({ page, context }) => {
  const w = await watch(page);
  await page.goto('/qr-code-scanner');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await page.locator('[data-file-input]').setInputFiles([
    { name: 'menu.png', mimeType: 'image/png', buffer: qrPng('https://example.com/menu?table=4') },
    { name: 'note.png', mimeType: 'image/png', buffer: qrPng('श्री गणेश ₹500') },
    { name: 'plain.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(photo(64, 48))) },
  ]);
  await page.getByRole('button', { name: 'Scan for QR codes' }).click();
  const out = page.locator('[data-text-output]');
  await expect(out).toHaveValue(/menu\.png: 1 QR code\n\n1\. A link \(not opened\)\. Check where it goes before you open it\.\nhttps:\/\/example\.com\/menu\?table=4/, { timeout: 30_000 });
  await expect(out).toHaveValue(/note\.png: 1 QR code\n\n1\. Text\.\nश्री गणेश ₹500/);
  await expect(out).toHaveValue(/plain\.png: no QR code found/);
  expect(context.pages()).toHaveLength(1);
  await expectClean(page, w);
});

test('a picture too big to decode safely is refused from its header with a plain message', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/qr-code-scanner');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  const huge = hostileFiles().find((f) => f.name === 'huge.png')!;
  await page.locator('[data-file-input]').setInputFiles({ name: huge.name, mimeType: 'image/png', buffer: Buffer.from(huge.bytes) });
  await page.getByRole('button', { name: 'Scan for QR codes' }).click();
  await expect(page.locator('[data-error]')).toContainText('huge.png is too complex');
  await expectClean(page, w);
});
