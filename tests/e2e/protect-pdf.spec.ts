import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { expectClean, watch } from './helpers.ts';

// Protect PDF in a real browser. The download is opened with pdf.js in Node, with and without the password.
// Every file is made up here (rule 3).

async function pdf(name: string) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage([300, 400]).drawText('Made-up statement', { x: 20, y: 350, size: 14, font });
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

async function text(bytes: Uint8Array, password?: string): Promise<string> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0, ...(password === undefined ? {} : { password }) });
  try {
    const doc = await task.promise;
    const tc = await (await doc.getPage(1)).getTextContent();
    return tc.items.map((it) => ('str' in it ? it.str : '')).join('');
  } finally {
    await task.destroy();
  }
}

async function open(page: Page) {
  await page.goto('/protect-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const password = (page: Page) => page.getByLabel('Password', { exact: true });
const again = (page: Page) => page.getByLabel('Type the password again');
const run = (page: Page) => page.getByRole('button', { name: 'Protect PDF' }).click();

test('the download opens only with the password', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await expect(password(page)).toHaveAttribute('type', 'password');
  await page.locator('[data-file-input]').setInputFiles([await pdf('statement.pdf')]);
  await password(page).fill('पासवर्ड ₹ river 42');
  await again(page).fill('पासवर्ड ₹ river 42');
  await run(page);
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('link', { name: 'Download statement-locked-by-desk.pdf' }).click({ timeout: 30_000 })]);
  const bytes = new Uint8Array(await readFile((await d.path())!));
  await expect(text(bytes)).rejects.toMatchObject({ name: 'PasswordException' });
  expect(await text(bytes, 'पासवर्ड ₹ river 42')).toBe('Made-up statement');
  await expectClean(page, w);
});
