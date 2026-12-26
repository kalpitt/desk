import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { expectClean, watch } from './helpers.ts';

// CSV to JSON in a real browser: a pasted table, a .csv file with semicolons, and back to CSV.

test('converts pasted CSV and a semicolon .csv file to JSON, and JSON back to CSV', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/csv-json');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  const out = page.locator('[data-text-output]');
  await page.getByLabel('CSV or JSON').fill('name,amount\n"Rao, A",₹500\nकिताब,007');
  await expect(out).toHaveValue(JSON.stringify([{ name: 'Rao, A', amount: '₹500' }, { name: 'किताब', amount: '007' }], null, 2));
  await page.locator('[data-text-file]').setInputFiles({ name: 'export.csv', mimeType: 'text/csv', buffer: Buffer.from('﻿a;b\n1;2,5\n') });
  await expect(out).toHaveValue(JSON.stringify([{ a: '1', b: '2,5' }], null, 2));
  await page.getByLabel('Convert', { exact: true }).selectOption('json-to-csv');
  await page.getByLabel('CSV or JSON').fill('[{"a":"x,y","b":1}]');
  // A text box shows CRLF as LF; the download keeps the CRLF line ends spreadsheets expect.
  await expect(out).toHaveValue('a,b\n"x,y",1');
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download converted-by-desk.csv' }).click()]);
  // The byte order mark in front makes Excel read ₹ and Hindi right.
  expect(await readFile((await d.path())!, 'utf8')).toBe('\uFEFFa,b\r\n"x,y",1');
  await expectClean(page, w);
});
