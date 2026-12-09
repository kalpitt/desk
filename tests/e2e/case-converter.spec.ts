import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { expectClean, watch } from './helpers.ts';

// Case converter in a real browser: the changed text appears as you type and change options, Hindi and ₹ survive.

async function open(page: Page) {
  await page.goto('/case-converter');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const output = (page: Page) => page.locator('[data-text-output]');

test('changes case as you type and as you pick another case', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Your text').fill('मेरा नाम ₹500 café userID list');
  await expect(output(page)).toHaveValue('मेरा नाम ₹500 CAFÉ USERID LIST');
  await page.getByLabel('Change to').selectOption('title');
  await expect(output(page)).toHaveValue('मेरा नाम ₹500 Café Userid List');
  await page.getByLabel('Change to').selectOption('camel');
  await expect(output(page)).toHaveValue('मेरानाम500CaféUserIdList');
  await page.getByLabel('Change to').selectOption('sentence');
  await page.getByLabel('Your text').fill('FIRST ONE. second one');
  await expect(output(page)).toHaveValue('First one. Second one');
  await expectClean(page, w);
});

test('downloads exactly the changed text as UTF-8', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Change to').selectOption('snake');
  await page.getByLabel('Your text').fill('First Name\nकिताब कि');
  await expect(output(page)).toHaveValue('first_name\nकिताब_कि');
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download converted-by-desk.txt' }).click()]);
  expect(d.suggestedFilename()).toBe('converted-by-desk.txt');
  expect(await readFile((await d.path())!, 'utf8')).toBe('first_name\nकिताब_कि');
  await expectClean(page, w);
});
