import { expect, test, type Page } from '@playwright/test';
import { strToU8, unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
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
