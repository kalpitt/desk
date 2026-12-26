import { expect, test } from '@playwright/test';
import { expectClean, watch } from './helpers.ts';

// Find a tool (src/site/home-search.ts): instant, on this device, keyboard and screen reader friendly.
test('the search box finds tools by the words people type, and Enter opens the first', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/');
  const box = page.getByRole('searchbox', { name: 'Find a tool' });
  // In the first screen, on a phone too.
  await expect(box).toBeInViewport();
  const results = page.locator('[data-find-results]');
  await expect(results).toBeHidden();
  await expect(page.locator('[data-popular]')).toBeVisible();

  await box.fill('shrink photo');
  await expect(results.locator('.open-item').first()).toHaveText(/^Compress image/);
  await expect(page.locator('[data-popular]')).toBeHidden();
  await expect(page.locator('[data-find-status]')).toHaveText(/^\d+ tools? match/);

  await box.fill('gps');
  await expect(results.locator('.open-item')).toHaveCount(1);
  await expect(results.locator('.open-item')).toHaveText(/^Remove photo metadata/);
  await expect(page.locator('[data-find-status]')).toHaveText('1 tool matches.');

  // Desk says what it cannot do, instead of an empty list.
  await box.fill('heic');
  await expect(results).toBeHidden();
  await expect(page.locator('[data-find-note]')).toHaveText(/HEIC/);
  await box.fill('qwzx');
  await expect(page.locator('[data-find-note]')).toHaveText('No tool matches “qwzx”. Try another word, or see all tools below.');

  // Many matches: six shown, the rest behind "Show all".
  await box.fill('pdf');
  await expect(results.locator('.open-item:visible')).toHaveCount(6);
  await page.locator('[data-find-all]').click();
  await expect(results.locator('.open-item:visible')).toHaveCount(await results.locator('.open-item').count());

  // Arrow keys move between the box and the matches; Escape empties the box.
  await box.fill('compress');
  await box.press('ArrowDown');
  await expect(results.locator('a').first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(results.locator('a').nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(box).toBeFocused();
  await box.press('Escape');
  await expect(box).toHaveValue('');
  await expect(results).toBeHidden();
  await expect(page.locator('[data-popular]')).toBeVisible();

  await box.fill('combine pdf');
  await box.press('Enter');
  await expect(page).toHaveURL(/\/merge-pdf$/);
  await expectClean(page, w);
});
