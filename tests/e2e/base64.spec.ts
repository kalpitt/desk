import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { makePng } from '../fixtures/hostile.ts';
import { expectClean, watch } from './helpers.ts';

// Base64 in a real browser: text round-trips with Hindi and ₹, files encode, binary decodes to a real file.

async function open(page: Page) {
  await page.goto('/base64');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const output = (page: Page) => page.locator('[data-text-output]');

test('encodes and decodes Hindi and ₹ exactly, in both alphabets', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Text or Base64').fill('किताब ₹500?');
  await expect(output(page)).toHaveValue(Buffer.from('किताब ₹500?').toString('base64'));
  await page.getByLabel('Alphabet').selectOption('url');
  await expect(output(page)).toHaveValue(Buffer.from('किताब ₹500?').toString('base64url'));
  await page.getByLabel('Do', { exact: true }).selectOption('decode');
  await page.getByLabel('Text or Base64').fill(Buffer.from('किताब ₹500?').toString('base64url'));
  await expect(output(page)).toHaveValue('किताब ₹500?');
  await expectClean(page, w);
});

test('encodes a file, and decoding a picture gives back the same bytes as a PNG download', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const png = Buffer.from(makePng(3, 2));
  await page.locator('[data-text-file]').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: png });
  await expect(output(page)).toHaveValue(png.toString('base64'));
  await page.getByLabel('Do', { exact: true }).selectOption('decode');
  await page.getByLabel('Text or Base64').fill(png.toString('base64'));
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download converted-by-desk.png' }).click()]);
  expect(Buffer.compare(await readFile((await d.path())!), png)).toBe(0);
  await expectClean(page, w);
});

test('points at the first character that is not Base64', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Do', { exact: true }).selectOption('decode');
  await page.getByLabel('Text or Base64').fill('aGVs\nbG*8h');
  await expect(page.locator('[data-metrics]')).toContainText('Line2Column3');
  await expect(output(page)).toHaveValue('bG*8h\n  ^');
  await expectClean(page, w);
});
