import { expect, test } from '@playwright/test';
import { expectClean, watch } from './helpers.ts';

// Remove line breaks in a real browser: lines join as you type and as options change; Hindi and ₹ survive.

test('joins broken lines, keeps paragraphs, and follows the options', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/remove-line-breaks');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  const out = page.locator('[data-text-output]');
  await page.getByLabel('Your text').fill('मेरा नाम\nराम है ₹500\n\n\nan exam-\nple   here');
  await expect(out).toHaveValue('मेरा नाम राम है ₹500\n\nan exam- ple here');
  await expect(page.locator('[data-metrics]')).toContainText('Line breaks removed3');
  await page.getByLabel('Join words split with a hyphen at the end of a line').check();
  await expect(out).toHaveValue('मेरा नाम राम है ₹500\n\nan example here');
  await page.getByLabel('Keep paragraph breaks (blank lines)').uncheck();
  await expect(out).toHaveValue('मेरा नाम राम है ₹500 an example here');
  await expectClean(page, w);
});
