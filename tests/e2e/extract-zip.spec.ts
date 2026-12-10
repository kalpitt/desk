import { expect, test, type Page } from '@playwright/test';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import { makeZipBomb, makePng } from '../fixtures/hostile.ts';
import { makeZip } from '../support/zip.ts';
import { expectClean, watch } from './helpers.ts';

// Extract ZIP in a real browser. Files come out byte for byte with their own names; hostile ZIPs get plain messages.
// Every ZIP is made up here (rule 3).

const upload = (name: string, buffer: Uint8Array) => ({ name, mimeType: 'application/zip', buffer: Buffer.from(buffer) });

async function open(page: Page) {
  await page.goto('/extract-zip');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const run = (page: Page) => page.getByRole('button', { name: 'Open ZIP' }).click();

test('lists every file with its folder, and each download keeps its own name and bytes', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const png = makePng(4, 3, 3);
  const zip = zipSync({
    'वेतन/पर्ची ₹.txt': strToU8('वेतन पर्ची ₹1,00,000.50'),
    'pics/dot.png': [png, { level: 0 }],
    'other/dot.png': strToU8('not a picture'),
  });
  await page.locator('[data-file-input]').setInputFiles([upload('archive.zip', zip)]);
  await run(page);
  await expect(page.locator('[data-text-output]')).toHaveValue(/other\/dot\.png/, { timeout: 30_000 });
  await expect(page.locator('.stamp')).toHaveText('UNZIPPED');
  const list = await page.locator('[data-text-output]').inputValue();
  expect(list.split('\n')).toEqual(['वेतन/पर्ची ₹.txt (43 bytes)', `pics/dot.png (${png.length} bytes)`, 'other/dot.png (13 bytes)']);
  await expect(page.locator('[data-metrics]')).toContainText('Files');
  await expect(page.locator('img.result-preview')).toHaveCount(1);

  // Headless Chromium names any download with letters outside ASCII "download", so the Hindi name is checked
  // on the link and its download attribute, and the bytes through the ZIP below.
  await expect(page.getByRole('link', { name: 'Download पर्ची ₹.txt' })).toHaveAttribute('download', 'पर्ची ₹.txt');
  // Not a real picture, so it downloads as plain bytes in every browser (Firefox opens real pictures in a tab).
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download dot (2).png' }).click()]);
  await expect(page.getByRole('link', { name: 'Download dot (2).png' })).toHaveAttribute('download', 'dot (2).png');
  expect(d.suggestedFilename()).toMatch(/^dot[ _]\(2\)\.png$/); // Safari's test build writes the space as _
  expect(await readFile((await d.path())!, 'utf8')).toBe('not a picture');

  const [z] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download all as ZIP' }).click()]);
  const entries = unzipSync(new Uint8Array(await readFile((await z.path())!)));
  expect(Object.keys(entries).sort()).toEqual(['dot (2).png', 'dot.png', 'पर्ची ₹.txt']);
  expect(entries['dot.png']).toEqual(png);
  expect(new TextDecoder().decode(entries['पर्ची ₹.txt'])).toBe('वेतन पर्ची ₹1,00,000.50');
  await expectClean(page, w);
});

test('a ZIP bomb is stopped before unpacking, and a locked ZIP gets a plain message', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([upload('bomb.zip', makeZipBomb())]);
  await run(page);
  await expect(page.locator('[data-error]')).toHaveText(/^bomb\.zip would unpack to far more data than a browser can safely hold/, { timeout: 30_000 });
  await page.locator('[data-file-input]').setInputFiles([upload('secret.zip', makeZip([{ name: 'a.txt', data: 'xx', flags: 1 }]))]);
  await run(page);
  await expect(page.locator('[data-error]')).toHaveText(/^secret\.zip is password-protected/, { timeout: 30_000 });
  await expectClean(page, w);
});

test('items it cannot unpack are listed as left out, and an empty ZIP says so', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const zip = makeZip([{ name: 'ok.txt', data: 'fine' }, { name: 'packed.bin', data: 'BZh91AY', method: 12 }]);
  await page.locator('[data-file-input]').setInputFiles([upload('mixed.zip', zip)]);
  await run(page);
  await expect(page.locator('[data-notice]')).toHaveText(/^At least one item could not be unpacked here/, { timeout: 30_000 });
  await expect(page.locator('[data-text-output]')).toHaveValue('ok.txt (4 bytes)\npacked.bin (left out: packed in a way Desk cannot unpack)');
  await expect(page.getByRole('link', { name: 'Download ok.txt' })).toBeVisible();
  await page.getByRole('button', { name: 'Start again' }).click();
  await page.locator('[data-file-input]').setInputFiles([upload('empty.zip', zipSync({ 'folder/': {} }))]);
  await run(page);
  await expect(page.locator('[data-notice]')).toHaveText('This ZIP has no files in it, only empty folders or nothing at all.', { timeout: 30_000 });
  await expectClean(page, w);
});
