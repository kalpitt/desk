import { expect, test, type Page } from '@playwright/test';
import { expectClean, watch } from './helpers.ts';

// ToolShell live text mode, driven through the test-only "Test live" tool.

async function open(page: Page) {
  await page.goto('/test-live');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const box = (page: Page) => page.getByLabel('Your text');
const result = (page: Page) => page.locator('[data-stage="result"]');
const output = (page: Page) => page.locator('[data-text-output]');
const error = (page: Page) => page.locator('[data-error]');

test('results appear as you type, with no run button, stamp or busy stage', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await expect(page.locator('[data-run]')).toHaveCount(0);
  await expect(page.locator('.stamp')).toHaveCount(0);
  await expect(page.locator('[data-reset]')).toHaveCount(0);
  await expect(result(page)).toBeHidden();

  await box(page).fill('नमस्ते ₹ abc');
  await expect(result(page)).toBeVisible();
  await expect(output(page)).toHaveValue('नमस्ते ₹ ABC');
  await expect(page.locator('[data-stage="busy"]')).toBeHidden();
  // The text box keeps focus while results update.
  await expect(box(page)).toBeFocused();

  // Changing an option runs again.
  await page.getByLabel('Change to').selectOption('lower');
  await box(page).fill('MiXeD');
  await expect(output(page)).toHaveValue('mixed');

  // Emptying the box hides the result without an error.
  await box(page).fill('');
  await expect(result(page)).toBeHidden();
  await expect(error(page)).toHaveText('');
  await expectClean(page, w);
});

test('a comparison shows removed and added text marked, as text never HTML, inline or side by side', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const diff = page.locator('[data-diff]');
  await box(page).fill('diff');
  await expect(diff).toBeVisible();
  await expect(diff.locator('del')).toHaveText('Removed: <b>old</b>');
  await expect(diff.locator('ins')).toHaveText('Added: <img src=x>new ₹');
  await expect(diff.locator('img, b')).toHaveCount(0);
  await expect(diff.locator('pre')).toHaveCount(1);
  await expect(diff.locator('pre')).toContainText('कि ');

  await page.getByLabel('Second text').fill('side');
  await expect(diff.locator('pre')).toHaveCount(2);
  await expect(diff.locator('.diff-column').first().locator('del')).toHaveCount(1);
  await expect(diff.locator('.diff-column').first().locator('ins')).toHaveCount(0);
  await expect(diff.locator('.diff-column').last().locator('ins')).toHaveCount(1);
  await expect(diff.locator('h3')).toHaveText(['First text', 'Second text']);

  await box(page).fill('diff same');
  await expect(page.locator('[data-notice]')).toHaveText('The two texts are the same.');
  await expect(diff.locator('del, ins')).toHaveCount(0);
  await expectClean(page, w);
});
