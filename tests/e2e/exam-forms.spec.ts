import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { sniff } from '../../src/shell/sniff.ts';
import { FORM_PAGES } from '../../src/site/forms.ts';
import { Codecs } from '../../src/tools/compress-image/codecs.ts';
import { photo } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

// Pages for one limit on an exam or job form (src/site/forms.ts): reached from home and the hub, and each button
// opens its tool already set for the limit. All photos are made up (rule 3).

const wasm = (pkg: string) => new URL(`../../node_modules/${pkg}`, import.meta.url).pathname;
const codecs = new Codecs(async (path) => WebAssembly.compile(await readFile(path)), {
  jpeg: wasm('@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm'),
  jpegDec: wasm('@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm'),
  webp: wasm('@jsquash/webp/codec/enc/webp_enc.wasm'),
  webpSimd: wasm('@jsquash/webp/codec/enc/webp_enc_simd.wasm'),
  oxipng: wasm('@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm'),
});

test('home links to the hub, and the hub lists every form page', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Photo, signature and PDF sizes for forms' }).click();
  await expect(page).toHaveURL(/\/exam-forms$/);
  await expect(page.locator('h1')).toHaveText('Photo, signature and PDF sizes for exam and job forms');
  for (const p of FORM_PAGES) await expect(page.locator('.form-list').getByRole('link', { name: p.h1, exact: true })).toHaveAttribute('href', `/${p.slug}`);
  await page.getByRole('link', { name: 'Resize a photo to under 20 KB' }).click();
  await expect(page).toHaveURL(/\/resize-image-to-20kb$/);
  await expect(page.locator('h1')).toHaveText('Resize a photo to under 20 KB');
  await expectClean(page, w);
});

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

test('Photo under 20 KB, from the page: a big phone photo comes out at most 20,000 bytes', async ({ page }) => {
  // Takes 18 to 30 s in WebKit in CI, so the 90 s wait below needs more than the usual 30 s for a whole test.
  test.setTimeout(120_000);
  const w = await watch(page);
  await page.goto('/resize-image-to-20kb');
  await page.getByRole('link', { name: 'Open Compress image set to 20 KB' }).click();
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  const big = Buffer.from(await codecs.encodeJpeg(photo(3000, 4000), 95));
  await page.locator('[data-file-input]').setInputFiles([{ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: big }]);
  await page.getByRole('button', { name: 'Compress images' }).click();
  await expect(page.locator('.stamp')).toBeVisible({ timeout: 90_000 });
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /^Download / }).first().click()]);
  const bytes = new Uint8Array(await readFile((await d.path())!));
  expect(sniff(bytes)).toBe('jpeg');
  expect(bytes.byteLength).toBeLessThanOrEqual(20_000);
  await expectClean(page, w);
});
