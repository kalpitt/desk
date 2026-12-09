import { expect, test, type Page } from '@playwright/test';
import { REDOS_CASES } from '../fixtures/hostile.ts';
import { expectClean, watch } from './helpers.ts';

// Regex tester in a real browser: matches as you type; every ReDoS pattern is stopped by the 2-second limit.

async function open(page: Page) {
  await page.goto('/regex-tester');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const pattern = (page: Page) => page.getByLabel('Regular expression (without the slashes)');

test('lists matches with positions and groups as you type', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.getByLabel('Text to search').fill('Total ₹500\nकिताब ₹90');
  await pattern(page).fill('₹(?<amount>\\d+)');
  await expect(page.locator('[data-metrics]')).toContainText('Matches2');
  await expect(page.locator('[data-text-output]')).toHaveValue(
    'Match 1, line 1, column 7: "₹500"\n  Group 1: "500"\n  Group amount: "500"\nMatch 2, line 2, column 7: "₹90"\n  Group 1: "90"\n  Group amount: "90"',
  );
  await expectClean(page, w);
});

test('every runaway pattern is stopped after 2 seconds and the tab keeps working', async ({ page, browserName }) => {
  test.setTimeout(60_000);
  const w = await watch(page);
  await open(page);
  const error = page.locator('[data-error]');
  for (const c of REDOS_CASES) {
    await page.getByLabel('Text to search').fill(c.input);
    await pattern(page).fill(c.pattern);
    if (browserName === 'webkit') {
      // JavaScriptCore has its own backtracking limit: it gives up on these patterns quickly and
      // reports no match, so our 2 second stop never fires there (Kalpit approved this check,
      // 9 Dec, as for Find and replace). The tab must still answer quickly with a result and no error.
      await expect(page.locator('[data-metrics]')).toBeVisible({ timeout: 2_000 });
      await expect(error).toHaveText('');
    } else {
      await expect(error).toHaveText('This took longer than 2 seconds, so it was stopped. Try shorter text or a simpler pattern.', { timeout: 10_000 });
    }
    // The page still responds: a simple pattern works straight after.
    await pattern(page).fill('\\w');
    await expect(error).toHaveText('');
    await expect(page.locator('[data-metrics]')).toBeVisible();
  }
  await expectClean(page, w);
});
