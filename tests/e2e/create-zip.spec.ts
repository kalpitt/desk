import { expect, test, type Page } from '@playwright/test';
import { strToU8, unzipSync } from 'fflate';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expectClean, watch } from './helpers.ts';

// Create ZIP in a real browser. Files and whole folders go in; the ZIP that comes out opens with the same names,
// folders and bytes. Every file is made up here (rule 3).

const text = 'वेतन पर्ची ₹1,00,000.50\n'.repeat(500);

async function open(page: Page) {
  await page.goto('/create-zip');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

async function makeAndDownload(page: Page) {
  await page.getByRole('button', { name: 'Make ZIP' }).click();
  const link = page.getByRole('link', { name: /^Download .*\.zip$/ });
  await expect(link).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('.stamp')).toHaveText('ZIPPED');
  const [d] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { link, entries: unzipSync(new Uint8Array(await readFile((await d.path())!))) };
}

test('files of any type, including an empty one, go into one ZIP with their bytes and Hindi names', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const odd = Uint8Array.from({ length: 3000 }, (_, i) => (i * 7919) % 256);
  await page.locator('[data-file-input]').setInputFiles([
    { name: 'वेतन पर्ची.txt', mimeType: 'text/plain', buffer: Buffer.from(strToU8(text)) },
    { name: 'data.bin', mimeType: 'application/octet-stream', buffer: Buffer.from(odd) },
    { name: 'empty.txt', mimeType: 'text/plain', buffer: Buffer.alloc(0) },
  ]);
  await expect(page.locator('[data-file-list] li')).toHaveCount(3);
  const { link, entries } = await makeAndDownload(page);
  // Several loose files have no one name to go by.
  await expect(link).toHaveAttribute('download', 'zipped-by-desk.zip');
  expect(Object.keys(entries)).toEqual(['वेतन पर्ची.txt', 'data.bin', 'empty.txt']);
  expect(new TextDecoder().decode(entries['वेतन पर्ची.txt'])).toBe(text);
  expect(entries['data.bin']).toEqual(odd);
  expect(entries['empty.txt']!.length).toBe(0);
  await expect(page.locator('[data-metrics]')).toContainText('Packed smaller');
  await expectClean(page, w);
});

test('a chosen folder keeps its layout and names the ZIP', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const root = mkdtempSync(join(tmpdir(), 'desk-zip-'));
  const folder = join(root, 'Tax papers');
  // Folder names are ASCII here: Playwright's folder upload hands the page empty files from folders with Hindi names,
  // which a person picking a folder never gets. Hindi folder names in the ZIP are checked in tests/unit/create-zip.test.ts.
  mkdirSync(join(folder, '2024', 'bills'), { recursive: true });
  writeFileSync(join(folder, 'notes.txt'), text);
  writeFileSync(join(folder, '2024', 'bills', 'bill.txt'), 'bill ₹500');
  await page.locator('[data-folder-input]').setInputFiles(folder);
  await expect(page.locator('[data-file-list]')).toContainText('Tax papers/2024/bills/bill.txt');
  const { link, entries } = await makeAndDownload(page);
  await expect(link).toHaveAttribute('download', 'Tax papers-zipped-by-desk.zip');
  expect(Object.keys(entries).sort()).toEqual(['Tax papers/2024/bills/bill.txt', 'Tax papers/notes.txt']);
  expect(new TextDecoder().decode(entries['Tax papers/2024/bills/bill.txt'])).toBe('bill ₹500');
  expect(new TextDecoder().decode(entries['Tax papers/notes.txt'])).toBe(text);
  await expectClean(page, w);
});

test('the fast setting stores files as they are, and one file names the ZIP after itself', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Packing').selectOption('store');
  await page.locator('[data-file-input]').setInputFiles([{ name: 'report.txt', mimeType: 'text/plain', buffer: Buffer.from(strToU8(text)) }]);
  const { link, entries } = await makeAndDownload(page);
  await expect(link).toHaveAttribute('download', 'report-zipped-by-desk.zip');
  expect(new TextDecoder().decode(entries['report.txt'])).toBe(text);
  // Stored, so the ZIP is bigger than the text; the sizes line says so plainly.
  await expect(page.locator('[data-metrics]')).toContainText('Stored as they are');
  await expectClean(page, w);
});

test('a long list of files shows the first ones and a count of the rest', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const many = Array.from({ length: 205 }, (_, i) => ({ name: `f${i}.txt`, mimeType: 'text/plain', buffer: Buffer.from(`file ${i}`) }));
  await page.locator('[data-file-input]').setInputFiles(many);
  await expect(page.locator('[data-file-list] li')).toHaveCount(201);
  await expect(page.locator('[data-file-list] .file-more')).toHaveText('and 5 more files');
  const { entries } = await makeAndDownload(page);
  expect(Object.keys(entries)).toHaveLength(205);
  expect(new TextDecoder().decode(entries['f204.txt'])).toBe('file 204');
  await expectClean(page, w);
});
