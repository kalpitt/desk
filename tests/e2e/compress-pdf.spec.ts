import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from '@cantoo/pdf-lib';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { Codecs } from '../../src/tools/compress-image/codecs.ts';
import { compressPdf, type Codec } from '../../src/tools/compress-pdf/shrink.ts';
import { makeLockedPdf } from '../fixtures/hostile.ts';
import { photo } from '../support/images.ts';
import { pdfWithText } from '../support/pdf-text.ts';
import { expectClean, watch } from './helpers.ts';

// Compress PDF in a real browser. The download is opened with pdf.js in Node: it is smaller, has the same pages and
// the same text, Hindi and ₹ included. Every file is made up here (rule 3).

const wasm = (pkg: string) => new URL(`../../node_modules/${pkg}`, import.meta.url).pathname;
const codecs = new Codecs(async (path) => WebAssembly.compile(await readFile(path)), {
  jpeg: wasm('@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm'),
  jpegDec: wasm('@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm'),
  webp: wasm('@jsquash/webp/codec/enc/webp_enc.wasm'),
  webpSimd: wasm('@jsquash/webp/codec/enc/webp_enc_simd.wasm'),
  oxipng: wasm('@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm'),
});

const upload = (name: string, bytes: Uint8Array) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });

async function photoPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfWithText([['वेतन पर्ची ₹1,00,000.50'], ['Page two text']]));
  const img = await doc.embedJpg(await codecs.encodeJpeg(photo(2400, 1600), 95));
  doc.getPage(0).drawImage(img, { x: 40, y: 300, width: 500, height: 333 });
  return doc.save({ useObjectStreams: false });
}

async function textAndPages(bytes: Uint8Array): Promise<{ pages: number; text: string }> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const doc = await task.promise;
    let text = '';
    for (let i = 1; i <= doc.numPages; i++) {
      const c = await (await doc.getPage(i)).getTextContent();
      text += c.items.map((it) => ('str' in it ? it.str : '')).join('') + '\n';
    }
    return { pages: doc.numPages, text };
  } finally {
    await task.destroy();
  }
}

async function open(page: Page) {
  await page.goto('/compress-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const run = (page: Page) => page.getByRole('button', { name: 'Compress PDF' }).click();

test('a PDF with a photo gets much smaller, with the same pages and selectable Hindi text', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const before = await photoPdf();
  await page.locator('[data-file-input]').setInputFiles([upload('payslip.pdf', before)]);
  await run(page);
  const link = page.getByRole('link', { name: 'Download payslip-compressed-by-desk.pdf' });
  await expect(link).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('.stamp')).toHaveText('COMPRESSED');
  const [d] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const after = new Uint8Array(await readFile((await d.path())!));
  expect(after.length).toBeLessThan(before.length / 2);
  expect(await textAndPages(after)).toEqual(await textAndPages(before));
  expect((await textAndPages(after)).text).toContain('वेतन पर्ची ₹1,00,000.50');
  await expect(page.locator('[data-metrics]')).toContainText('Photos made smaller');
  await expectClean(page, w);
});

test('a PDF that cannot shrink comes back unchanged, and a locked one gets a plain message', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  // Compressed once already (in Node, with the same code), so there is nothing left to save.
  const packed = (await compressPdf({ name: 'a.pdf', bytes: Uint8Array.from(pdfWithText([['hi']])).buffer }, 0, 'lossless', {} as Codec)).bytes;
  await page.locator('[data-file-input]').setInputFiles([upload('done.pdf', packed)]);
  await run(page);
  await expect(page.locator('[data-notice]')).toHaveText('This file could not be made smaller, so you get the original back, unchanged.', { timeout: 60_000 });
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /^Download done/ }).click()]);
  expect(new Uint8Array(await readFile((await d.path())!))).toEqual(packed);

  await page.getByRole('button', { name: 'Start again' }).click();
  await page.locator('[data-file-input]').setInputFiles([upload('secret.pdf', makeLockedPdf())]);
  await run(page);
  await expect(page.locator('[data-error]')).toHaveText(/^secret\.pdf is password-protected/, { timeout: 30_000 });
  await expectClean(page, w);
});
