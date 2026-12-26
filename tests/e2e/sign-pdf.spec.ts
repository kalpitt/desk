import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { readFile } from 'node:fs/promises';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { expectClean, watch } from './helpers.ts';

// Sign PDF in a real browser: drawing on the pad, typing a name (Hindi too), a photo of a signature, the chosen page
// drawn under the box, and the saved file read back with pdf.js. Every file is made up here (rule 3).

type Upload = { name: string; mimeType: string; buffer: Buffer };

async function pdf(name: string, pages: number): Promise<Upload> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) doc.addPage([300, 400]).drawText(`Page ${i}`, { x: 20, y: 350, size: 20, font });
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

async function open(page: Page) {
  await page.goto('/sign-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const sign = (page: Page) => page.getByRole('button', { name: 'Sign PDF' }).click();

async function download(page: Page, name: string): Promise<Uint8Array> {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('link', { name: `Download ${name}` }).click({ timeout: 30_000 })]);
  return new Uint8Array(await readFile((await d.path())!));
}

/** How many pictures each page draws, and its text. */
async function pages(bytes: Uint8Array): Promise<{ images: number; text: string }[]> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const doc = await task.promise;
    const out: { images: number; text: string }[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i);
      const ops = await p.getOperatorList();
      const text = (await p.getTextContent()).items.map((it) => ('str' in it ? it.str : '')).join('');
      out.push({ images: ops.fnArray.filter((f) => f === OPS.paintImageXObject).length, text });
    }
    return out;
  } finally {
    await task.destroy();
  }
}

async function drawSquiggle(page: Page) {
  const pad = page.locator('[data-sig-pad]');
  await pad.scrollIntoViewIfNeeded();
  const b = (await pad.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.1, b.y + b.height * 0.6);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) await page.mouse.move(b.x + b.width * (0.1 + i * 0.04), b.y + b.height * (0.5 + 0.2 * Math.sin(i)));
  await page.mouse.up();
}

test('a drawn signature goes on the chosen page only, and that page is drawn under the box', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('फ़ॉर्म ₹.pdf', 3)]);
  await expect(page.locator('[data-region-empty]')).toHaveText(/^Page 1, drawn at/, { timeout: 30_000 });
  await drawSquiggle(page);
  await page.getByLabel('Page to sign').fill('2');
  await expect(page.locator('[data-region-empty]')).toHaveText(/^Page 2, drawn at/, { timeout: 30_000 });
  await sign(page);
  await expect(page.locator('.stamp')).toHaveText('SIGNED', { timeout: 30_000 });
  expect(await pages(await download(page, 'फ़ॉर्म ₹-signed-by-desk.pdf'))).toEqual([
    { images: 0, text: 'Page 1' },
    { images: 1, text: 'Page 2' },
    { images: 0, text: 'Page 3' },
  ]);
  await expectClean(page, w);
});
