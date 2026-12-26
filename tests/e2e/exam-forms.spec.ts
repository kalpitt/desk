import { expect, test } from '@playwright/test';
import { FORM_PAGES } from '../../src/site/forms.ts';
import { expectClean, watch } from './helpers.ts';

for (const p of FORM_PAGES) {
  test(`${p.h1}: every link opens its tool with the options set`, async ({ page }) => {
    const w = await watch(page);
    for (const l of p.links) {
      await page.goto(`/${p.slug}`);
      await expect(page.locator('h1')).toHaveText(p.h1);
      await page.getByRole('link', { name: l.label, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/${l.tool}(\\?|$)`));
      await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
      for (const [id, v] of Object.entries(l.preset)) {
        const el = page.locator(`#opt-${id}`);
        if (typeof v === 'boolean') await (v ? expect(el).toBeChecked() : expect(el).not.toBeChecked());
        else {
          await expect(el).toHaveValue(String(v));
          await expect(el).toBeVisible();
        }
      }
    }
    await expectClean(page, w);
  });
}
