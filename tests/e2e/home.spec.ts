import { expect, test } from '@playwright/test';
import { makePdf, makePng } from '../fixtures/hostile.ts';
import { expectClean, watch } from './helpers.ts';

// The file card on the home page (src/site/home.ts): a short reading moment, then what Desk found in the chosen
// files and the tools that open them. All files are made up (AGENTS.md rule 3).

const pdf = (name: string) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(makePdf()) });
const gif = { name: 'बजट ₹.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a\x01\x00\x01\x00', 'latin1') };

test('a PDF shows a reading moment, then a card with its name, type, size and the tools that open it', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/');
  const card = page.locator('[data-home-card]');
  await expect(card).toBeHidden();
  const file = pdf('इनवॉइस ₹ Q3.pdf');
  await page.locator('[data-home-input]').setInputFiles(file);

  // The card replaces the drop area at once, with the file's name, while it is read.
  await expect(card).toHaveAttribute('data-state', 'reading');
  await expect(page.locator('[data-home-drop]')).toBeHidden();
  await expect(page.locator('[data-card-name]')).toHaveText('इनवॉइस ₹ Q3.pdf');
  await expect(page.locator('[data-card-reading]')).toBeVisible();

  await expect(card).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('[data-card-reading]')).toBeHidden();
  await expect(page.locator('[data-card-tag]')).toHaveText('PDF file');
  const version = /%PDF-(\d\.\d)/.exec(file.buffer.toString('latin1'))![1];
  await expect(page.locator('[data-card-meta]')).toHaveText(`PDF ${version} · ${file.buffer.length} bytes`);
  await expect(page.locator('[data-card-local]')).toHaveText('Read in this browser only. Your files stay on this device.');
  // Nothing is uploaded, so the card never says so (tool descriptions below may mention uploading elsewhere).
  for (const part of ['[data-card-tag]', '[data-card-meta]', '[data-card-local]', '[data-home-status]']) await expect(page.locator(part)).not.toContainText(/upload/i);
  await expect(page.locator('[data-home-status]')).toHaveText(/^इनवॉइस ₹ Q3\.pdf is ready\. \d+ tools can open it\.$/);
  // Focus moves to the card, so keyboard and screen reader users start there.
  await expect(page.locator('[data-card-name]')).toBeFocused();

  // Compress PDF is the main action; four are shown, the rest behind "Show all".
  await expect(page.locator('.open-item-main')).toHaveText(/^Compress PDF/);
  await expect(page.locator('.open-item:visible')).toHaveCount(4);
  await expect(page.locator('.open-item', { hasText: 'Rotate PDF' })).toBeHidden();
  const all = page.locator('[data-card-all]');
  await expect(all).toHaveText(/^Show all \d+ tools for PDF files$/);
  await all.click();
  await expect(all).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.open-item', { hasText: 'Rotate PDF' })).toBeVisible();
  // Tools for other kinds of file are not offered.
  await expect(page.locator('[data-card-tools]')).not.toContainText('Compress image');
  // The directory stays whole.
  await expect(page.locator('.card', { hasText: 'Compress image' })).toBeVisible();

  // Change file goes back to the drop area.
  await page.locator('[data-card-another]').click();
  await expect(card).toBeHidden();
  await expect(page.locator('[data-home-drop]')).toBeVisible();
  await expectClean(page, w);
});

test('an image shows its size in pixels; several files list each one', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/');
  await page.locator('[data-home-input]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(makePng(640, 480)) });
  await expect(page.locator('[data-home-card]')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('[data-card-tag]')).toHaveText('PNG file');
  await expect(page.locator('[data-card-meta]')).toHaveText(/^PNG · 640 × 480 px · \d+ bytes$/);
  await expect(page.locator('.open-item-main')).toHaveText(/^Compress image/);

  await page.locator('[data-home-input]').setInputFiles([1, 2, 3, 4, 5, 6, 7].map((i) => pdf(`part-${i}.pdf`)));
  await expect(page.locator('[data-card-tag]')).toHaveText('7 PDF files');
  await expect(page.locator('[data-card-name]')).toHaveText('7 files');
  await expect(page.locator('[data-card-files] li')).toHaveCount(6);
  await expect(page.locator('[data-card-files] li').last()).toHaveText('and 2 more');
  await expect(page.locator('.open-item-main')).toHaveText(/^Merge PDF/);
  // Split PDF takes one file at a time.
  await expect(page.locator('[data-card-tools]')).not.toContainText('Split PDF');
  await expectClean(page, w);
});

test('mixed and unsupported files say so and offer the tools that take any file', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/');
  await page.locator('[data-home-input]').setInputFiles(gif);
  await expect(page.locator('[data-home-card]')).toHaveAttribute('data-state', 'ready');
  // A GIF is recognised, but no tool opens it yet.
  await expect(page.locator('[data-card-tag]')).toHaveText('GIF file');
  await expect(page.locator('[data-card-tag]')).toHaveAttribute('data-unknown', 'true');
  await expect(page.locator('[data-card-name]')).toHaveText('बजट ₹.gif');
  await expect(page.locator('[data-card-note]')).toHaveText('No tool here opens this type of file yet.');
  await expect(page.locator('.open-item-main')).toHaveCount(0);
  await expect(page.locator('.open-item:visible')).toHaveText([/^Create ZIP/, /^Hash generator/, /^Base64/]);
  await expect(page.locator('[data-card-all]')).toBeHidden();

  // A file of no known type.
  await page.locator('[data-home-input]').setInputFiles({ name: 'sheet.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from([0x50, 0x00, 0xff, 0x01, 0x00]) });
  await expect(page.locator('[data-card-tag]')).toHaveText('Unknown type');
  await expect(page.locator('[data-card-meta]')).toHaveText('Unknown type · 5 bytes');

  // PDF and WebP: no tool takes both (the test-only echo tool takes PDF and PNG).
  const webp = Buffer.from('RIFF\x1a\x00\x00\x00WEBPVP8 ', 'latin1');
  await page.locator('[data-home-input]').setInputFiles([pdf('a.pdf'), pdf('b.pdf'), { name: 'c.webp', mimeType: 'image/webp', buffer: webp }]);
  await expect(page.locator('[data-card-tag]')).toHaveText('Mixed: 2 PDF, 1 WebP');
  await expect(page.locator('[data-card-note]')).toContainText('No single tool opens all of these files together.');
  await expect(page.locator('.open-item:visible')).toHaveText([/^Create ZIP/]);
  await expectClean(page, w);
});

test('with reduced motion the card appears ready at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.locator('[data-home-input]').setInputFiles(pdf('x.pdf'));
  // No reading state is ever set: the first state seen is ready.
  await expect(page.locator('[data-home-card]')).toHaveAttribute('data-state', 'ready', { timeout: 500 });
});

test('the popular tools sit under the headline, in the first screen, and lead to their pages', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/');
  const popular = page.getByRole('navigation', { name: 'Popular' });
  await expect(popular.getByRole('link')).toHaveText(['Compress image', 'Merge PDF', 'Remove photo metadata', 'Compress PDF']);
  // Seen without scrolling, on a phone too.
  for (const link of await popular.getByRole('link').all()) await expect(link).toBeInViewport({ ratio: 1 });
  await popular.getByRole('link', { name: 'Merge PDF' }).click();
  await expect(page).toHaveURL(/\/merge-pdf$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Merge PDF');
  await expectClean(page, w);
});

test('touch screens are not told to drop a file; mouse users are', async ({ page }) => {
  await page.goto('/');
  const touch = await page.evaluate(() => matchMedia('(hover: none) and (pointer: coarse)').matches);
  const hint = page.locator('[data-home-drop] .dropzone-hint');
  if (touch) {
    expect(await hint.innerText()).toBe('You will see the tools that can open it.');
  } else {
    expect(await hint.innerText()).toBe('Drop a file on the desk. You will see the tools that can open it.');
  }
  await page.goto('/compress-image');
  const toolHint = page.locator('[data-dropzone] .dropzone-hint');
  expect(await toolHint.innerText()).toBe(touch ? 'JPG, PNG or WebP only.' : 'or drop them here. JPG, PNG or WebP only.');
});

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

test('a tool found by search gets the file chosen on the home page', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/');
  await page.locator('[data-home-input]').setInputFiles(pdf('इनवॉइस ₹.pdf'));
  await expect(page.locator('[data-home-card]')).toHaveAttribute('data-state', 'ready');
  await page.getByRole('searchbox', { name: 'Find a tool' }).fill('split');
  await page.locator('[data-find-results] a').first().click();
  await expect(page).toHaveURL(/\/split-pdf/);
  await expect(page.getByText('इनवॉइस ₹.pdf').first()).toBeVisible();
  await expectClean(page, w);
});
