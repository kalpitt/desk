import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { hostileFiles, makePdf, makePng } from '../fixtures/hostile.ts';
import { expectClean, watch } from './helpers.ts';

// ToolShell behaviour, driven through the test-only "Test echo" tool. Real tools add their own outcome tests.

type Upload = { name: string; mimeType: string; buffer: Buffer };
const pdf = (name = 'a.pdf', text?: string): Upload => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(makePdf(text)) });

async function open(page: Page) {
  await page.goto('/test-echo');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

async function choose(page: Page, files: Upload[]) {
  await page.locator('[data-file-input]').setInputFiles(files);
}

async function mode(page: Page, value: string) {
  await page.getByLabel('Behaviour').selectOption(value);
}

const run = (page: Page) => page.getByRole('button', { name: 'Echo files' }).click();
const error = (page: Page) => page.locator('[data-error]');
const status = (page: Page) => page.locator('[data-status]');

test('a finished job shows the stamp and downloads exactly the processed bytes', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const input = pdf('report.pdf', 'Unchanged ₹ text');
  await choose(page, [input]);
  await expect(page.locator('[data-file-list] li')).toHaveCount(1);
  await expect(status(page)).toHaveText('1 file chosen.');
  await page.getByLabel('Also count bytes').check();
  await run(page);

  await expect(page.locator('[data-stage="result"]')).toBeVisible();
  await expect(page.locator('.stamp')).toHaveText('ECHOED');
  await expect(status(page)).toHaveText('Done.');
  await expect(page.locator('[data-result-heading]')).toBeFocused();
  await expect(page.locator('[data-metrics]')).toContainText(new Intl.NumberFormat('en-IN').format(input.buffer.length));

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /Download report-echoed-by-desk\.pdf/ }).click()]);
  expect(download.suggestedFilename()).toBe('report-echoed-by-desk.pdf');
  const got = await readFile((await download.path())!);
  expect(Buffer.compare(got, input.buffer)).toBe(0);

  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(page.locator('[data-stage="input"]')).toBeVisible();
  await expect(page.locator('[data-file-list] li')).toHaveCount(0);
  await expectClean(page, w);
});

test('damaged and locked files get their own plain message', async ({ page }) => {
  await open(page);
  await choose(page, [pdf('first.pdf'), pdf('second.pdf')]);
  await mode(page, 'damaged');
  await run(page);
  await expect(error(page)).toHaveText('second.pdf looks damaged, so it could not be read. Try another copy of it.');
  await mode(page, 'locked');
  await run(page);
  await expect(error(page)).toHaveText('first.pdf is password-protected. Unlock it first, then try again.');
});

test('an unexpected error shows a generic message and never the error text', async ({ page }) => {
  await open(page);
  await choose(page, [pdf()]);
  await mode(page, 'crash');
  await run(page);
  await expect(error(page)).toContainText('Something went wrong, and nothing was saved.');
  await expect(page.locator('body')).not.toContainText('secret');
  // "Report a problem" appears with the error: an email link with the tool and the shown message, never the error text.
  const report = page.getByRole('link', { name: 'Report a problem' }).first();
  await expect(page.locator('[data-report]')).toBeVisible();
  const href = decodeURIComponent((await page.locator('[data-report-link]').getAttribute('href'))!);
  expect(href).toMatch(/^mailto:tiwari\.kalpit@gmail\.com\?subject=Desk: problem with /);
  expect(href).toContain('Message shown: Something went wrong, and nothing was saved.');
  expect(href).not.toContain('secret');
  await expect(report).toBeVisible();
  // Gone again once the next run starts cleanly.
  await mode(page, 'shrink');
  await run(page);
  await expect(page.locator('[data-report]')).toBeHidden();
});

test('Cancel stops the job at once and the page stays usable', async ({ page }) => {
  await open(page);
  await choose(page, [pdf()]);
  await mode(page, 'slow');
  await run(page);
  await expect(page.locator('[data-stage="busy"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(status(page)).toHaveText('Stopped. Nothing was saved.');
  await expect(page.locator('[data-stage="input"]')).toBeVisible();
  await mode(page, 'echo');
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible();
});

test('a runaway job is stopped by the time limit and the page stays responsive', async ({ page }) => {
  await open(page);
  await choose(page, [pdf()]);
  await mode(page, 'hang');
  const started = Date.now();
  await run(page);
  // The main thread must stay responsive while the worker spins.
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await expect(error(page)).toHaveText('This took longer than 3 seconds, so it was stopped. Try a smaller file.', { timeout: 10_000 });
  expect(Date.now() - started).toBeLessThan(9_000);
});

test('the page survives a worker that runs out of memory or is stopped, and works again after @memory', async ({ page }) => {
  await open(page);
  await choose(page, [pdf()]);
  await mode(page, 'oom');
  await run(page);
  await expect(error(page)).toHaveText(/needs more memory than your browser allows|Something went wrong|took longer than/, { timeout: 15_000 });
  await mode(page, 'echo');
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible();
});

test('no hostile file hangs or crashes the page, and the shell refuses what it can judge itself', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  for (const f of hostileFiles()) {
    await choose(page, [{ name: f.name, mimeType: 'application/octet-stream', buffer: Buffer.from(f.bytes) }]);
    await run(page);
    const outcome = () =>
      page.evaluate(() => {
        const root = document.querySelector<HTMLElement>('[data-tool-shell]')!;
        if (root.dataset.state === 'result') return 'result';
        return document.querySelector('[data-error]')!.textContent ? 'error' : 'pending';
      });
    await expect.poll(outcome, { message: f.name, timeout: 10_000 }).not.toBe('pending');
    if ((await outcome()) === 'result') {
      await page.getByRole('button', { name: 'Start again' }).click();
    } else {
      await page.locator('[data-file-list] button').first().click();
    }
  }
  // Outcomes ToolShell decides itself, before any tool code runs. Damaged, locked, huge and ZIP-bomb
  // outcomes belong to each real tool's tests, because this test tool does not parse files.
  const refused: [string, string][] = [
    ['empty.pdf', 'empty.pdf is empty (0 bytes). Choose another file.'],
    ['bomb.zip', 'bomb.zip is not a PDF, PNG or text file, whatever its name says.'],
    ['random.bin', 'random.bin is not a PDF, PNG or text file, whatever its name says.'],
  ];
  for (const [name, message] of refused) {
    const f = hostileFiles().find((x) => x.name === name)!;
    await choose(page, [{ name, mimeType: 'application/octet-stream', buffer: Buffer.from(f.bytes) }]);
    await run(page);
    await expect(error(page)).toHaveText(message);
    await page.locator('[data-file-list] button').first().click();
  }
  // Binary junk named like an image must be refused, not processed.
  await choose(page, [{ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from([0, 1, 2, 3, 0, 255, 0, 7]) }]);
  await run(page);
  await expect(error(page)).toContainText('photo.png is not a');
  await expectClean(page, w);
});

test('the whole flow works with the keyboard alone', async ({ page }) => {
  await open(page);
  const input = page.locator('[data-file-input]');
  // Tab from the top of the page until the file input has focus.
  for (let i = 0; i < 15 && !(await input.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(input).toBeFocused();
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Space');
  await (await chooser).setFiles([pdf('keys.pdf'), { name: 'pic.png', mimeType: 'image/png', buffer: Buffer.from(makePng(4, 4)) }]);
  await expect(status(page)).toHaveText('2 files chosen.');

  // keys.pdf is first, so its Up button is disabled and skipped.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Move keys.pdf down' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Remove keys.pdf' })).toBeFocused();
  await page.keyboard.press('Tab'); // Move pic.png up (its Down button is disabled)
  await expect(page.getByRole('button', { name: 'Move pic.png up' })).toBeFocused();
  await page.keyboard.press('Tab'); // Remove pic.png
  await page.keyboard.press('Tab'); // Behaviour select
  await expect(page.getByLabel('Behaviour')).toBeFocused();
  await page.keyboard.press('Tab'); // checkbox
  await page.keyboard.press('Space');
  await expect(page.getByLabel('Also count bytes')).toBeChecked();
  await page.keyboard.press('Tab'); // Level slider
  await expect(page.getByLabel('Level')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-slider-value]')).toHaveText('41 %');
  await page.keyboard.press('Tab'); // Run
  await expect(page.getByRole('button', { name: 'Echo files' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-result-heading]')).toBeFocused();
  await expect(status(page)).toHaveText('Done.');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: /Download keys-echoed-by-desk\.pdf/ })).toBeFocused();
});
