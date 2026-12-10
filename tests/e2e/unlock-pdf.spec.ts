import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { expectClean, watch } from './helpers.ts';

// Unlock PDF in a real browser. The download must open in pdf.js without a password. Every file is made up (rule 3).

async function locked(name: string, password: string) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage([300, 400]).drawText('Made-up bank statement', { x: 20, y: 350, size: 14, font });
  doc.encrypt({ userPassword: password, ownerPassword: `${password}-owner`, algorithm: 'AES-256' });
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save({ useObjectStreams: false })) };
}

async function text(bytes: Uint8Array): Promise<string> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const doc = await task.promise;
    const tc = await (await doc.getPage(1)).getTextContent();
    return tc.items.map((it) => ('str' in it ? it.str : '')).join('');
  } finally {
    await task.destroy();
  }
}

async function open(page: Page) {
  await page.goto('/unlock-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const box = (page: Page) => page.getByLabel('The PDF\'s password');
const run = (page: Page) => page.getByRole('button', { name: 'Unlock PDF' }).click();

test('the download opens without a password', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await expect(box(page)).toHaveAttribute('type', 'password');
  await page.locator('[data-file-input]').setInputFiles([await locked('statement.pdf', 'RAVI0101')]);
  await box(page).fill('RAVI0101');
  await run(page);
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('link', { name: 'Download statement-unlocked-by-desk.pdf' }).click({ timeout: 30_000 })]);
  expect(await text(new Uint8Array(await readFile((await d.path())!)))).toBe('Made-up bank statement');
  await expectClean(page, w);
});

test('a wrong password gets a plain message', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await locked('statement.pdf', 'RAVI0101')]);
  await box(page).fill('ravi0101');
  await run(page);
  await expect(page.locator('[data-error]')).toHaveText('That is not the password for statement.pdf. Check it and try again. Desk cannot find or guess a password.', { timeout: 30_000 });
  await expectClean(page, w);
});
