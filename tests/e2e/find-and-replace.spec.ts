import { expect, test, type Page } from '@playwright/test';
import { REDOS_CASES } from '../fixtures/hostile.ts';
import { expectClean, watch } from './helpers.ts';

// Find and replace in a real browser: replaces as you type, counts, and a runaway pattern is stopped by the time limit.

async function open(page: Page) {
  await page.goto('/find-and-replace');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const output = (page: Page) => page.locator('[data-text-output]');

test('replaces every match as you type, in Hindi and English, and counts them', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Your text').fill('किताब ₹500. Desk desk कि');
  await page.getByLabel('Find', { exact: true }).fill('desk');
  await page.getByLabel('Replace with').fill('मेज़');
  await expect(output(page)).toHaveValue('किताब ₹500. मेज़ मेज़ कि');
  await expect(page.locator('[data-metrics]')).toContainText('Replacements2');
  await page.getByLabel('Match capital and small letters exactly').check();
  await expect(output(page)).toHaveValue('किताब ₹500. Desk मेज़ कि');
  await expectClean(page, w);
});

test('regular expressions with groups, and a broken pattern gets a plain message', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Your text').fill('Asha Rao');
  await page.getByLabel('Find is a regular expression').check();
  await page.getByLabel('Find', { exact: true }).fill('(\\w+) (\\w+)');
  await page.getByLabel('Replace with').fill('$2 $1');
  await expect(output(page)).toHaveValue('Rao Asha');
  await page.getByLabel('Find', { exact: true }).fill('(\\w+');
  await expect(page.locator('[data-error]')).toContainText('not a valid regular expression');
  await expectClean(page, w);
});

test('a pattern that would run forever is stopped after 3 seconds, and the page keeps working', async ({ page, browserName }) => {
  const w = await watch(page);
  await open(page);
  const bad = REDOS_CASES[0]!;
  await page.getByLabel('Find is a regular expression').check();
  await page.getByLabel('Your text').fill(bad.input);
  await page.getByLabel('Find', { exact: true }).fill(bad.pattern);
  if (browserName === 'webkit') {
    // JavaScriptCore has its own backtracking limit: it gives up on this pattern quickly and
    // reports no match, so our 3 second stop never fires there (Kalpit approved this check,
    // 9 Dec). The tab must still answer quickly with a result and no error.
    await expect(page.locator('[data-metrics]')).toBeVisible({ timeout: 3_000 });
    await expect(page.locator('[data-error]')).toHaveText('');
  } else {
    await expect(page.locator('[data-error]')).toHaveText('This took longer than 3 seconds, so it was stopped. Try shorter text or a simpler pattern.', { timeout: 10_000 });
  }
  await page.getByLabel('Find', { exact: true }).fill('a');
  await expect(page.locator('[data-error]')).toHaveText('');
  await expect(page.locator('[data-metrics]')).toBeVisible();
  await expectClean(page, w);
});
