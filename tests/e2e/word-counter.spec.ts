import { expect, test, type Page } from '@playwright/test';
import { expectClean, watch } from './helpers.ts';

// Word counter in a real browser: counts change as you type, Hindi and ₹ are counted right, nothing leaves the page.

async function open(page: Page) {
  await page.goto('/word-counter');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

/** The counts shown under the box, by label. */
async function counts(page: Page): Promise<Record<string, string>> {
  const dl = page.locator('[data-metrics]');
  await expect(dl).toBeVisible();
  const labels = await dl.locator('dt').allTextContents();
  const values = await dl.locator('dd').allTextContents();
  return Object.fromEntries(labels.map((l, i) => [l, values[i] ?? '']));
}

test('counts English text as you type, with no button to press', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await expect(page.getByRole('button', { name: 'Count words' })).toHaveCount(0);
  await page.getByLabel('Your text').fill('The quick brown fox jumps over the lazy dog. It was not amused!');
  await expect(page.locator('[data-metrics] dd').first()).toHaveText('13');
  expect(await counts(page)).toEqual({
    Words: '13',
    Characters: '63',
    'Characters without spaces': '51',
    Sentences: '2',
    Paragraphs: '1',
    'Reading time (minutes)': '1',
  });
  // Typing more updates the counts.
  await page.getByLabel('Your text').pressSequentially(' Another one.');
  await expect(page.locator('[data-metrics] dd').first()).toHaveText('15');
  await expectClean(page, w);
});

test('counts Hindi and ₹ correctly', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Your text').fill('मेरा नाम राम है।\nकिताब ₹500 की है।');
  await expect(page.locator('[data-metrics] dd').first()).toHaveText('8');
  const c = await counts(page);
  expect(c.Sentences).toBe('2');
  expect(c.Paragraphs).toBe('2');
  await expectClean(page, w);
});

test('large text is counted with Indian digit grouping, and text over the limit is refused', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const box = page.getByLabel('Your text');
  await box.fill('word '.repeat(120_000));
  await expect(page.locator('[data-metrics] dd').first()).toHaveText('1,20,000');
  await box.fill('x'.repeat(1_000_001));
  await expect(page.locator('[data-error]')).toHaveText('That text is longer than 10,00,000 characters, the limit here.');
  await expect(page.locator('[data-metrics]')).toBeHidden();
  await expectClean(page, w);
});
