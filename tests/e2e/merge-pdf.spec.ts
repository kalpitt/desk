import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, rgb } from '@cantoo/pdf-lib';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { makeLockedPdf, makePdf } from '../fixtures/hostile.ts';
import { expectClean, watch } from './helpers.ts';

// Merge PDF in a real browser, against the real headers. The downloaded file is opened with pdf.js in Node
// to check the outcome: page order, selectable text and bookmarks. All files are made up (AGENTS.md rule 3).

type Upload = { name: string; mimeType: string; buffer: Buffer };
const pdf = (name: string, text: string): Upload => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(makePdf(text)) });

async function open(page: Page) {
  await page.goto('/merge-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const choose = (page: Page, files: Upload[]) => page.locator('[data-file-input]').setInputFiles(files);
const row = (page: Page, name: string) => page.locator('[data-file-list] li', { hasText: name });

/** The merged file is named after the first file in the list (src/shell/names.ts). */
async function download(page: Page, name: string): Promise<Uint8Array> {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: `Download ${name}` }).click()]);
  expect(d.suggestedFilename()).toBe(name);
  return new Uint8Array(await readFile((await d.path())!));
}

async function inspect(bytes: Uint8Array): Promise<{ texts: string[]; outline: string[] }> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const doc = await task.promise;
    const texts: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const tc = await (await doc.getPage(i)).getTextContent();
      texts.push(tc.items.map((it) => ('str' in it ? it.str : '')).join(''));
    }
    const outline = ((await doc.getOutline()) ?? []).map((o) => o.title);
    return { texts, outline };
  } finally {
    await task.destroy();
  }
}

test('merges files in the order shown, with text selectable and a bookmark per file', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await choose(page, [pdf('first.pdf', 'Page from first'), pdf('second.pdf', 'Page from second'), pdf('रिपोर्ट ₹.pdf', 'Page from third')]);
  // [first, second, R] -> R up -> [first, R, second] -> second up -> [first, second, R] -> second up -> [second, first, R]
  await page.getByRole('button', { name: 'Move रिपोर्ट ₹.pdf up' }).click();
  await page.getByRole('button', { name: 'Move second.pdf up' }).click();
  await page.getByRole('button', { name: 'Move second.pdf up' }).click();
  await expect(page.locator('[data-file-list] .file-name')).toHaveText(['second.pdf', 'first.pdf', 'रिपोर्ट ₹.pdf']);
  await page.getByRole('button', { name: 'Merge PDFs' }).click();

  await expect(page.locator('.stamp')).toHaveText('MERGED');
  // A merge is not a compression: pages and files, not "before, after, smaller".
  await expect(page.locator('[data-metrics]')).toContainText('Files merged3');
  await expect(page.locator('[data-metrics]')).toContainText('Pages3');
  await expect(page.locator('[data-sizes]')).toBeHidden();
  await expect(page.locator('[data-stage="result"]')).not.toContainText('smaller');
  // A file result has no text, so no Copy text or text Download buttons.
  await expect(page.getByRole('button', { name: 'Copy text' })).toBeHidden();
  // Named after the first file as shown after reordering, not the first one chosen.
  const result = await inspect(await download(page, 'second-merged-by-desk.pdf'));
  expect(result.texts).toEqual(['Page from second', 'Page from first', 'Page from third']);
  expect(result.outline).toEqual(['second', 'first', 'रिपोर्ट ₹']);
  await expectClean(page, w);
});

test('the bookmark option can be turned off', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await choose(page, [pdf('a.pdf', 'A'), pdf('b.pdf', 'B')]);
  await page.getByLabel('Add a bookmark for each file').uncheck();
  await page.getByRole('button', { name: 'Merge PDFs' }).click();
  const result = await inspect(await download(page, 'a-merged-by-desk.pdf'));
  expect(result.texts).toEqual(['A', 'B']);
  expect(result.outline).toEqual([]);
  await expectClean(page, w);
});

test('each file shows a thumbnail of its first page and its page count', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const doc = await PDFDocument.create();
  for (let i = 0; i < 3; i++) doc.addPage([300, 400]).drawRectangle({ x: 50, y: 50, width: 200, height: 300, color: rgb(0, 0, 0) });
  await choose(page, [pdf('one.pdf', 'One'), { name: 'boxes.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) }]);
  await expect(row(page, 'one.pdf').locator('.file-pages')).toHaveText('1 page');
  await expect(row(page, 'boxes.pdf').locator('.file-pages')).toHaveText('3 pages', { timeout: 15_000 });
  const thumb = row(page, 'boxes.pdf').locator('.file-thumb img');
  await expect(thumb).toHaveAttribute('src', /^blob:/);
  // The thumbnail is really the page: portrait 3:4, and mostly black from the box.
  const facts = await thumb.evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const x = c.getContext('2d')!;
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let dark = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i]! < 64) dark++;
    return { w: img.naturalWidth, h: img.naturalHeight, darkShare: dark / (c.width * c.height) };
  });
  expect(facts.h).toBe(160);
  expect(facts.w).toBe(120);
  expect(facts.darkShare).toBeGreaterThan(0.4);
  await expectClean(page, w);
});

test('one file is not enough', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await choose(page, [pdf('only.pdf', 'Only')]);
  await page.getByRole('button', { name: 'Merge PDFs' }).click();
  await expect(page.locator('[data-error]')).toHaveText('Choose at least 2 files.');
  await expectClean(page, w);
});

test('a locked file is named, and the others can still be merged after removing it', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await choose(page, [pdf('a.pdf', 'A'), { name: 'secret.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makeLockedPdf()) }, pdf('b.pdf', 'B')]);
  await page.getByRole('button', { name: 'Merge PDFs' }).click();
  await expect(page.locator('[data-error]')).toHaveText('secret.pdf is password-protected. Unlock it first, then try again.');
  await page.getByRole('button', { name: 'Remove secret.pdf' }).click();
  await page.getByRole('button', { name: 'Merge PDFs' }).click();
  expect((await inspect(await download(page, 'a-merged-by-desk.pdf'))).texts).toEqual(['A', 'B']);
  await expectClean(page, w);
});

test('a cut-off file is named as damaged', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const whole = makePdf('Cut');
  await choose(page, [pdf('a.pdf', 'A'), { name: 'cut.pdf', mimeType: 'application/pdf', buffer: Buffer.from(whole.subarray(0, whole.length / 2)) }]);
  await page.getByRole('button', { name: 'Merge PDFs' }).click();
  await expect(page.locator('[data-error]')).toHaveText('cut.pdf looks damaged, so it could not be read. Try another copy of it.');
  await expectClean(page, w);
});

test('120 files merge in order without freezing the page @memory', async ({ page }) => {
  test.setTimeout(120_000);
  const w = await watch(page);
  await open(page);
  const files = Array.from({ length: 120 }, (_, i) => pdf(`part-${String(i + 1).padStart(3, '0')}.pdf`, `Part ${i + 1}`));
  await choose(page, files);
  await expect(page.locator('[data-status]')).toHaveText('120 files chosen.');
  await page.getByRole('button', { name: 'Merge PDFs' }).click();
  // The page stays responsive while previews and the merge run in workers.
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 60_000 });
  const result = await inspect(await download(page, 'part-001-merged-by-desk.pdf'));
  expect(result.texts.length).toBe(120);
  expect(result.texts[0]).toBe('Part 1');
  expect(result.texts[119]).toBe('Part 120');
  await expectClean(page, w);
});
