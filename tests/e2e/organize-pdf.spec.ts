import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { makeLockedPdf } from '../fixtures/hostile.ts';
import { expectClean, watch } from './helpers.ts';

// Organize PDF pages in a real browser: the page grid, ticking, the buttons, undo, dragging, and the saved order,
// read back with pdf.js in Node. Every file is made up here (rule 3).

type Upload = { name: string; mimeType: string; buffer: Buffer };

async function pdf(name: string, pages: number): Promise<Upload> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) doc.addPage([300, 400]).drawText(`Page ${i}`, { x: 20, y: 350, size: 30, font });
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

async function open(page: Page) {
  await page.goto('/organize-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const save = (page: Page) => page.getByRole('button', { name: 'Save PDF' }).click();
const tick = (page: Page, n: number) => page.getByRole('checkbox', { name: `Page ${n}`, exact: true }).check();
const act = (page: Page, name: string) => page.locator('[data-pages-tools]').getByRole('button', { name, exact: true }).click();
const shown = (page: Page) => page.locator('.page-tile .page-name').allTextContents();

async function download(page: Page, name: string): Promise<Uint8Array> {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('link', { name: `Download ${name}` }).click({ timeout: 30_000 })]);
  return new Uint8Array(await readFile((await d.path())!));
}

async function texts(bytes: Uint8Array): Promise<string[]> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const doc = await task.promise;
    const out: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) out.push((await (await doc.getPage(i)).getTextContent()).items.map((it) => ('str' in it ? it.str : '')).join(''));
    return out;
  } finally {
    await task.destroy();
  }
}

test('every page is drawn; ticked pages are deleted and moved, undo works, and the saved file follows', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('रिपोर्ट ₹.pdf', 5)]);
  await expect(page.locator('[data-pages-status]')).toHaveText('5 pages, 0 ticked.', { timeout: 30_000 });
  await expect(page.locator('.page-frame img')).toHaveCount(5, { timeout: 30_000 });
  await tick(page, 3);
  await tick(page, 5);
  await expect(page.locator('[data-pages-status]')).toHaveText('5 pages, 2 ticked.');
  await act(page, 'Delete');
  await expect(page.locator('[data-pages-status]')).toHaveText('3 of 5 pages kept, 0 ticked.');
  expect(await shown(page)).toEqual(['Page 1', 'Page 2', 'Page 4']);
  await tick(page, 4);
  await act(page, 'Move to start');
  expect(await shown(page)).toEqual(['Page 4', 'Page 1', 'Page 2']);
  await act(page, 'Undo');
  expect(await shown(page)).toEqual(['Page 1', 'Page 2', 'Page 4']);
  await act(page, 'Move earlier');
  await act(page, 'Move earlier');
  expect(await shown(page)).toEqual(['Page 4', 'Page 1', 'Page 2']);
  await save(page);
  await expect(page.locator('.stamp')).toHaveText('ORGANIZED', { timeout: 30_000 });
  expect(await texts(await download(page, 'रिपोर्ट ₹-organized-by-desk.pdf'))).toEqual(['Page 4', 'Page 1', 'Page 2']);
  await expectClean(page, w);
});

test('a page dragged before another moves there, and the keyboard alone can move a page', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('drag.pdf', 4)]);
  await expect(page.locator('[data-pages-status]')).toHaveText('4 pages, 0 ticked.', { timeout: 30_000 });
  const tile = (n: number) => page.locator(`.page-tile[data-page="${n}"]`);
  await tile(4).dragTo(tile(1), { targetPosition: { x: 5, y: 40 } });
  expect(await shown(page)).toEqual(['Page 4', 'Page 1', 'Page 2', 'Page 3']);
  // Keyboard: focus the tick box, tick it with the space bar, then press a button with Enter.
  await page.getByRole('checkbox', { name: 'Page 1', exact: true }).focus();
  await page.keyboard.press('Space');
  await page.locator('[data-pages-tools]').getByRole('button', { name: 'Move to end' }).focus();
  await page.keyboard.press('Enter');
  expect(await shown(page)).toEqual(['Page 4', 'Page 2', 'Page 3', 'Page 1']);
  await save(page);
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 30_000 });
  expect(await texts(await download(page, 'drag-organized-by-desk.pdf'))).toEqual(['Page 4', 'Page 2', 'Page 3', 'Page 1']);
  await expectClean(page, w);
});

test('nothing changed gives the original back; a locked file is not drawn and gets a plain error', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await pdf('same.pdf', 2)]);
  await expect(page.locator('[data-pages-status]')).toHaveText('2 pages, 0 ticked.', { timeout: 30_000 });
  await save(page);
  await expect(page.locator('[data-notice]')).toHaveText(/^No page was moved or deleted/, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Start again' }).click();
  await page.locator('[data-file-input]').setInputFiles([{ name: 'secret.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makeLockedPdf()) }]);
  await expect(page.locator('[data-pages-status]')).toHaveText(/^The pages of this PDF could not be drawn/, { timeout: 30_000 });
  await save(page);
  await expect(page.locator('[data-error]')).toHaveText(/^secret\.pdf is password-protected/, { timeout: 30_000 });
  await expectClean(page, w);
});
