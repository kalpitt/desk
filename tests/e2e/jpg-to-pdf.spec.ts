import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { codecs } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

// JPG to PDF in a real browser, against the real headers (CSP with WASM). The PDF is opened with pdf.js in Node
// to check the pages: how many, in which order and which way round. Images are made up (rule 3).

type Upload = { name: string; mimeType: string; buffer: Buffer };

const jpg = async (name: string, w: number, h: number): Promise<Upload> => ({ name, mimeType: 'image/jpeg', buffer: Buffer.from(await codecs.encodeJpeg(photo(w, h), 90)) });

/** Each page's shape, and the pixel size of every picture drawn on it. */
async function pageShapes(bytes: Uint8Array): Promise<string[]> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const doc = await task.promise;
    const out: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i);
      const v = p.getViewport({ scale: 1 });
      const ops = await p.getOperatorList();
      const pictures = ops.fnArray.flatMap((fn, k) => (fn === OPS.paintImageXObject ? [`${ops.argsArray[k][1]}x${ops.argsArray[k][2]}`] : []));
      out.push([v.width > v.height ? 'wide' : 'tall', ...pictures].join(' '));
    }
    return out;
  } finally {
    await task.destroy();
  }
}

async function open(page: Page) {
  await page.goto('/jpg-to-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

async function download(page: Page, name: string): Promise<Uint8Array> {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: `Download ${name}` }).click()]);
  return new Uint8Array(await readFile((await d.path())!));
}

test('puts JPG, PNG and WebP pictures into one PDF, in the order shown', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const webp: Upload = { name: 'banner.webp', mimeType: 'image/webp', buffer: Buffer.from(await codecs.encodeWebp(photo(600, 200), 80)) };
  const png: Upload = { name: 'स्कैन ₹.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(photo(200, 400, true))) };
  await page.locator('[data-file-input]').setInputFiles([await jpg('wide.jpg', 800, 500), png, webp]);
  await expect(page.locator('[data-file-list] .file-thumb img')).toHaveCount(3, { timeout: 15_000 });
  // [wide, scan, banner] -> scan up -> [scan, wide, banner]
  await page.getByRole('button', { name: 'Move स्कैन ₹.png up' }).click();
  await page.getByRole('button', { name: 'Make PDF' }).click();
  await expect(page.locator('.stamp')).toHaveText('CONVERTED', { timeout: 60_000 });
  expect(await pageShapes(await download(page, 'स्कैन ₹-converted-by-desk.pdf'))).toEqual(['tall 200x400', 'wide 800x500', 'wide 600x200']);
  await expectClean(page, w);
});
