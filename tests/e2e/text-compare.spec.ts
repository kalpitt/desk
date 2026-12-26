import { expect, test, type Page } from '@playwright/test';
import { expectClean, watch } from './helpers.ts';

// Text compare in a real browser: differences marked as you type, inline and side by side, Hindi words whole.

async function open(page: Page) {
  await page.goto('/text-compare');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

test('marks removed and added words as you type, inline and side by side', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('First text (the original)').fill('मेरा नाम राम है। Price ₹500.');
  await page.getByLabel('Second text (the changed version)').fill('मेरा नाम श्याम है। Price ₹600.');
  const diff = page.locator('[data-diff]');
  await expect(diff.locator('del')).toHaveText(['Removed: राम', 'Removed: 500']);
  await expect(diff.locator('ins')).toHaveText(['Added: श्याम', 'Added: 600']);
  await expect(page.locator('[data-metrics]')).toContainText('Removed words2Added words2');

  await page.getByLabel('Show').selectOption('side-by-side');
  await expect(diff.locator('pre')).toHaveCount(2);
  // The first text shows only removals, the second only additions.
  await expect(diff.locator('.diff-column').first().locator('del')).toHaveText(['Removed: राम', 'Removed: 500']);
  await expect(diff.locator('.diff-column').first().locator('ins')).toHaveCount(0);
  await expect(diff.locator('.diff-column').last().locator('ins')).toHaveText(['Added: श्याम', 'Added: 600']);
  await expect(diff.locator('.diff-column').last().locator('del')).toHaveCount(0);
  await expectClean(page, w);
});

test('says when the texts are the same, and line mode can ignore extra spaces', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Compare', { exact: true }).selectOption('lines');
  await page.getByLabel('First text (the original)').fill('x  =  1\ny = 2');
  await page.getByLabel('Second text (the changed version)').fill('x = 1\ny = 2');
  await expect(page.locator('[data-diff] del')).toHaveCount(1);
  await page.getByLabel('Ignore extra spaces in lines').check();
  await expect(page.locator('[data-notice]')).toHaveText('The two texts are the same.');
  await expect(page.locator('[data-diff] del')).toHaveCount(0);
  await expectClean(page, w);
});

test('word by word says when only spaces or line breaks differ', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('First text (the original)').fill('Total  ₹500\nदो दिन');
  await page.getByLabel('Second text (the changed version)').fill('Total ₹500 दो दिन');
  await expect(page.locator('[data-notice]')).toHaveText('The words are the same. Only spaces or line breaks differ. Compare letter by letter to see where.');
  await page.getByLabel('Compare', { exact: true }).selectOption('characters');
  await expect(page.locator('[data-diff] del')).not.toHaveCount(0);
  await expect(page.locator('[data-notice]')).toBeHidden();
  await expectClean(page, w);
});
