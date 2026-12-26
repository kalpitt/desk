import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { makePdf } from '../fixtures/hostile.ts';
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
