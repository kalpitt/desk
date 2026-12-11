import { expect, test, type Page } from '@playwright/test';
import { expectClean, watch } from './helpers.ts';

// JSON formatter in a real browser: formats as you type, keeps big numbers, points at errors.

async function open(page: Page) {
  await page.goto('/json-formatter');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const output = (page: Page) => page.locator('[data-text-output]');

test('formats and minifies as you type, keeping big numbers and Hindi exactly', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Your JSON').fill('{"id":12345678901234567890,"name":"किताब ₹500","tags":[]}');
  await expect(output(page)).toHaveValue('{\n  "id": 12345678901234567890,\n  "name": "किताब ₹500",\n  "tags": []\n}');
  await page.getByLabel('Show').selectOption('minify');
  await expect(output(page)).toHaveValue('{"id":12345678901234567890,"name":"किताब ₹500","tags":[]}');
  await expect(page.getByRole('link', { name: 'Download formatted-by-desk.json' })).toBeVisible();
  await expectClean(page, w);
});

test('shows the line and column of the first error', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Your JSON').fill('{\n  "a": 1,\n  "b": 2,\n}');
  await expect(page.locator('[data-notice]')).toContainText('not valid');
  await expect(page.locator('[data-metrics]')).toContainText('Line4Column1');
  await expect(output(page)).toHaveValue('}\n^');
  await expectClean(page, w);
});
