import { expect, test } from '@playwright/test';
import { photo, storedPng } from '../support/images.ts';
import { watch } from './helpers.ts';

// TEMPORARY diagnostic (draft PR, never merged): which load fails now and then in WebKit in
// handoff.spec.ts:106 ("Failed to load resource")? Same steps, with every failed request and the error's source written out.

const big = { name: 'फोटो ₹.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(photo(640, 480))) };
const small = { name: 'other.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(photo(64, 48))) };

for (let i = 0; i < 15; i++) {
  for (const sw of ['allowed', 'blocked'] as const) {
    test(`crop image from home, service worker ${sw} ${i}`, async ({ page }) => {
      const w = await watch(page);
      if (sw === 'blocked') await page.route('**/sw.js', (r) => r.abort());
      const seen: string[] = [];
      page.on('requestfailed', (r) => seen.push(`failed ${r.url().slice(0, 120)} ${r.failure()?.errorText ?? ''} sw=${String(r.serviceWorker() !== null)}`));
      page.on('console', (m) => {
        if (m.type() === 'error') seen.push(`console ${m.text()} at ${m.location().url.slice(0, 120)}`);
      });
      await page.goto('/');
      await page.locator('[data-home-input]').setInputFiles([big]);
      await expect(page.locator('[data-home-card]')).toHaveAttribute('data-state', 'ready');
      await page.locator('.card', { hasText: 'Crop image' }).getByRole('link').click();
      await page.waitForURL((u) => u.pathname === '/crop-image');
      await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
      await expect(page.locator('[data-region-stage] img')).toBeInViewport();
      await expect(page.locator('[data-region-stage] img')).toHaveJSProperty('complete', true);
      await expect(page.locator('[data-file-list] .file-thumb img')).toHaveJSProperty('complete', true);
      await page.locator('[data-file-input]').setInputFiles([small]);
      await expect(page.locator('[data-file-list] li')).toHaveText([/other\.png/]);
      // Give a late quiet save time to finish, as a slow runner would.
      await page.waitForTimeout(1500);
      const controlled = await page.evaluate(() => navigator.serviceWorker.controller !== null);
      expect(seen, `controlled=${String(controlled)}`).toEqual(sw === 'blocked' ? seen.filter((s) => s.includes('sw.js')) : []);
      expect(w.external).toEqual([]);
    });
  }
}
