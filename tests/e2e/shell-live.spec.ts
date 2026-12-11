import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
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

test('only the latest text is shown when an older run finishes later', async ({ page }) => {
  await open(page);
  await box(page).fill('slow one');
  await page.waitForTimeout(300);
  await box(page).fill('fast');
  await expect(output(page)).toHaveValue('FAST');
  await page.waitForTimeout(800);
  await expect(output(page)).toHaveValue('FAST');
});

test('Download gives exactly the result text, as UTF-8', async ({ page }) => {
  await open(page);
  await box(page).fill('हिंदी ₹ text');
  await expect(output(page)).toHaveValue('हिंदी ₹ TEXT');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download live-by-desk.txt' }).click()]);
  expect(download.suggestedFilename()).toBe('live-by-desk.txt');
  expect(await readFile((await download.path())!, 'utf8')).toBe('हिंदी ₹ TEXT');
});

test('Copy puts the result text on the clipboard, or says how to copy it', async ({ page, context, browserName }) => {
  // Only Chromium lets a test grant and read the clipboard. Other browsers must still give one of the two answers.
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  await box(page).fill('copy ₹ me');
  await expect(output(page)).toHaveValue('COPY ₹ ME');
  await page.getByRole('button', { name: 'Copy text' }).click();
  const status = page.locator('[data-status]');
  await expect(status).toHaveText(/^(Copied\.|Your browser did not allow copying\. Select the text and copy it yourself\.)$/);
  if (browserName === 'chromium') {
    await expect(status).toHaveText('Copied.');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('COPY ₹ ME');
  }
});

test('text over the limit is refused without starting a worker', async ({ page }) => {
  await open(page);
  await box(page).fill('x'.repeat(51));
  await expect(error(page)).toHaveText('That text is longer than 50 characters, the limit here.');
  await expect(result(page)).toBeHidden();
  await box(page).fill('ok');
  await expect(error(page)).toHaveText('');
  await expect(output(page)).toHaveValue('OK');
});

test('a run that never ends is stopped by the time limit, and the page stays usable', async ({ page }) => {
  await open(page);
  await box(page).fill('hang forever');
  await expect(error(page)).toHaveText('This took longer than 2 seconds, so it was stopped. Try shorter text or a simpler pattern.');
  await expect(result(page)).toBeHidden();
  await box(page).fill('fine');
  await expect(output(page)).toHaveValue('FINE');
  await expect(error(page)).toHaveText('');
});

test('input a tool finds invalid gets a notice, with the result still shown', async ({ page }) => {
  await open(page);
  await box(page).fill('invalid {');
  await expect(page.locator('[data-notice]')).toHaveText('This is not valid. The first problem is at the line and column shown below, marked with ^.');
  await expect(output(page)).toHaveValue('invalid {\n^');
});

test('errors from the worker are worded by ToolShell', async ({ page }) => {
  await open(page);
  await box(page).fill('damaged text');
  await expect(error(page)).toHaveText('This file looks damaged, so it could not be read. Try another copy of it.');
  await box(page).fill('pattern [');
  await expect(error(page)).toHaveText('That pattern is not a valid regular expression. Check for a bracket or a backslash that is not closed or escaped.');
});

test('text options feed the job, re-run a live tool as you type, and are cut at their limit', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  // The large text box sits under the main text box, outside the Options box.
  await expect(page.locator('fieldset.options').getByLabel('Second text')).toHaveCount(0);
  await expect(page.locator('.text-boxes').getByLabel('Second text')).toBeVisible();
  await box(page).fill('abc');
  await expect(output(page)).toHaveValue('ABC');
  await page.getByLabel('Add at the end').fill(' ₹ नमस्ते');
  await expect(output(page)).toHaveValue('ABC ₹ नमस्ते');
  await page.getByLabel('Second text').fill('दूसरा पाठ');
  await expect(page.locator('[data-metrics]')).toContainText('Second text characters9');
  // maxlength stops typing past the limit, and ToolShell cuts anything longer that gets in another way.
  await page.getByLabel('Add at the end').evaluate((el: HTMLInputElement) => {
    el.removeAttribute('maxlength');
    el.value = '0123456789ABCDEF';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(output(page)).toHaveValue('ABC0123456789');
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

test('a text tool that also takes a file runs on the file at once, and typing goes back to the text', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const fileInput = page.locator('[data-text-file]');
  await box(page).fill('typed');
  await expect(output(page)).toHaveValue('TYPED');
  await fileInput.setInputFiles({ name: 'नोट.bin', mimeType: 'application/octet-stream', buffer: Buffer.from([0, 1, 2, 255, 0xe2, 0x82, 0xb9]) });
  await expect(output(page)).toHaveValue('file नोट.bin, 7 bytes, upper');
  await expect(page.locator('[data-text-file-name]')).toHaveText('Using the file नोट.bin (7 bytes) instead of the text box.');
  // Options re-run on the file.
  await page.getByLabel('Change to').selectOption('lower');
  await expect(output(page)).toHaveValue('file नोट.bin, 7 bytes, lower');
  // Typing drops the file.
  await box(page).fill('again');
  await expect(output(page)).toHaveValue('again');
  await expect(page.locator('[data-text-file-name]')).toHaveText('');
  // Remove also drops it.
  await fileInput.setInputFiles({ name: 'a.bin', mimeType: 'application/octet-stream', buffer: Buffer.from([1]) });
  await expect(output(page)).toHaveValue('file a.bin, 1 bytes, lower');
  await page.getByRole('button', { name: 'Remove' }).click();
  await expect(output(page)).toHaveValue('again');
  await expectClean(page, w);
});

test('a file over the limit, an empty file and a damaged file get worded errors naming the file', async ({ page }) => {
  await open(page);
  const fileInput = page.locator('[data-text-file]');
  await fileInput.setInputFiles({ name: 'big.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(101, 1) });
  await expect(error(page)).toHaveText('big.bin is too big. The limit here is 100 bytes.');
  await fileInput.setInputFiles({ name: 'empty.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(0) });
  await expect(error(page)).toHaveText('empty.bin is empty (0 bytes). Choose another file.');
  await fileInput.setInputFiles({ name: 'damaged.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(5, 1) });
  await expect(error(page)).toHaveText('damaged.bin looks damaged, so it could not be read. Try another copy of it.');
});
