import { expect, test } from '@playwright/test';
import { expectClean, watch } from './helpers.ts';

// UUID generator in a real browser: a UUID is there when the page opens, options change it at once, and the button
// makes a new set.

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test('shows a UUID on opening, makes lists and new sets, version 7 in time order', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/uuid-generator');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  const out = page.locator('[data-text-output]');
  await expect(out).toHaveValue(/^[0-9a-f-]{36}\n$/);
  const first = (await out.inputValue()).trim();
  expect(first).toMatch(V4);

  await page.getByRole('button', { name: 'Make new UUIDs' }).click();
  await expect(out).not.toHaveValue(`${first}\n`);
  expect((await out.inputValue()).trim()).toMatch(V4);

  await page.getByLabel('How many').fill('200');
  await page.getByLabel('Version').selectOption('v7');
  await expect.poll(async () => (await out.inputValue()).trim().split('\n').length).toBe(200);
  const list = (await out.inputValue()).trim().split('\n');
  for (const u of list) expect(u).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect([...list].sort()).toEqual(list);
  // The time inside is now, give or take a minute.
  expect(Math.abs(parseInt(list[0]!.replace(/-/g, '').slice(0, 12), 16) - Date.now())).toBeLessThan(60_000);

  await page.getByLabel('With hyphens').uncheck();
  await page.getByLabel('Capital letters').check();
  await expect.poll(async () => (await out.inputValue()).split('\n')[0]).toMatch(/^[0-9A-F]{12}7[0-9A-F]{19}$/);
  await expectClean(page, w);
});
