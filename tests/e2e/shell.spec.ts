import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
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

test('a worker can load and run a WebAssembly file shipped by the build, under the CSP', async ({ page, request }) => {
  // The build ships src/tools/_test-echo/add.wasm unchanged under a hashed name in /assets/.
  const shipped = JSON.parse(await readFile('.build/shipped.json', 'utf8')) as { outputs: string[] };
  const wasmPath = '/' + shipped.outputs.find((o) => /^assets\/add-[A-Z0-9]+\.wasm$/.test(o));
  const res = await request.get(wasmPath);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toBe('application/wasm');
  expect(res.headers()['content-security-policy']).toContain("'wasm-unsafe-eval'");

  const w = await watch(page);
  await open(page);
  await choose(page, [pdf()]);
  await mode(page, 'wasm');
  await run(page);
  await expect(page.locator('[data-stage="result"]')).toBeVisible();
  await expect(page.locator('[data-metrics]')).toContainText('WASM 2 + 3');
  await expect(page.locator('[data-metrics]')).toContainText('5');
  await expectClean(page, w);
});

test('a 0-byte file is refused before any work, naming the file', async ({ page }) => {
  await open(page);
  await choose(page, [{ name: 'empty.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(0) }]);
  await run(page);
  await expect(error(page)).toHaveText('empty.pdf is empty (0 bytes). Choose another file.');
  await expect(page.locator('[data-stage="busy"]')).toBeHidden();
});

test('a renamed file is judged by its contents', async ({ page }) => {
  await open(page);
  await choose(page, [{ name: 'photo.pdf', mimeType: 'application/pdf', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]) }]);
  await run(page);
  await expect(error(page)).toHaveText('photo.pdf is not a PDF, PNG or text file, whatever its name says.');
});

test('size and count limits are enforced with the real numbers', async ({ page }) => {
  await open(page);
  await choose(page, [{ name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.concat([Buffer.from(makePdf()), Buffer.alloc(1_000_001)]) }]);
  await run(page);
  await expect(error(page)).toHaveText('big.pdf is too big. The limit here is 1 MB per file.');
  await page.locator('[data-file-list] button').click();
  await choose(page, [pdf('1.pdf'), pdf('2.pdf'), pdf('3.pdf'), pdf('4.pdf')]);
  await run(page);
  await expect(error(page)).toHaveText('That is more than 3 files, the limit here. Remove some and try again.');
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

test('progress is shown and announced', async ({ page }) => {
  await open(page);
  await choose(page, [pdf()]);
  await mode(page, 'slow');
  await run(page);
  await expect(status(page)).toHaveText(/Working on it: (25|50|75|100)%\./);
  await expect(page.locator('.stamp')).toBeVisible();
});

test('the not-smaller notice is worded by ToolShell', async ({ page }) => {
  await open(page);
  await choose(page, [pdf()]);
  await mode(page, 'not-smaller');
  await run(page);
  await expect(page.locator('[data-notice]')).toHaveText('This file could not be made smaller, so you get the original back, unchanged.');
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

test('a second tap while starting does not start a second job', async ({ page }) => {
  await open(page);
  await choose(page, [pdf()]);
  await mode(page, 'slow');
  await page.getByRole('button', { name: 'Echo files' }).dblclick();
  await expect(page.locator('[data-stage="busy"]')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(status(page)).toHaveText('Stopped. Nothing was saved.');
  // If a second worker had started, it would finish and show a result now.
  await page.waitForTimeout(2_500);
  await expect(page.locator('[data-stage="input"]')).toBeVisible();
  await expect(page.locator('[data-stage="result"]')).toBeHidden();
});

test('download links still work after going away and coming back', async ({ page }) => {
  await open(page);
  const input = pdf('back.pdf');
  await choose(page, [input]);
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible();
  await page.goto('/privacy');
  await page.goBack();
  if (await page.locator('[data-stage="result"]').isVisible()) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /Download back-echoed-by-desk\.pdf/ }).click()]);
    expect(Buffer.compare(await readFile((await download.path())!), input.buffer)).toBe(0);
  } else {
    // Not restored from the back/forward cache: a fresh page with the input stage is also fine.
    await expect(page.locator('[data-stage="input"]')).toBeVisible();
  }
});

test('status and error regions are live regions', async ({ page }) => {
  await open(page);
  await expect(status(page)).toHaveAttribute('role', 'status');
  await expect(error(page)).toHaveAttribute('role', 'alert');
});

const names = (page: Page) => page.locator('[data-file-list] .file-name').allTextContents();

test('files can be reordered with Up and Down, focus follows the file, and the job gets the new order', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await choose(page, [pdf('one.pdf', 'First'), pdf('two.pdf', 'Second'), pdf('three.pdf', 'Third')]);
  await expect(page.getByRole('button', { name: 'Move one.pdf up' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Move three.pdf down' })).toBeDisabled();

  await page.getByRole('button', { name: 'Move one.pdf down' }).click();
  expect(await names(page)).toEqual(['two.pdf', 'one.pdf', 'three.pdf']);
  await expect(status(page)).toHaveText('one.pdf is now number 2 of 3.');
  await expect(page.getByRole('button', { name: 'Move one.pdf down' })).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await names(page)).toEqual(['two.pdf', 'three.pdf', 'one.pdf']);
  // At the bottom, Down is disabled, so focus moves to Up on the same file.
  await expect(page.getByRole('button', { name: 'Move one.pdf up' })).toBeFocused();
  await page.getByRole('button', { name: 'Move three.pdf up' }).click();
  expect(await names(page)).toEqual(['three.pdf', 'two.pdf', 'one.pdf']);

  await run(page);
  await expect(page.locator('.stamp')).toBeVisible();
  const links = await page.locator('[data-downloads] a').allTextContents();
  expect(links.map((t) => t.replace(/^Download /, ''))).toEqual(['three-echoed-by-desk.pdf', 'two-echoed-by-desk.pdf', 'one-echoed-by-desk.pdf']);
  // Each download is still the right file's bytes, not just the right name.
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /three-echoed-by-desk\.pdf/ }).click()]);
  expect((await readFile((await download.path())!)).toString('latin1')).toContain('(Third)');
  await expectClean(page, w);
});

test('files can be reordered by dragging', async ({ page }) => {
  await open(page);
  await choose(page, [pdf('one.pdf'), pdf('two.pdf'), pdf('three.pdf')]);
  await page.locator('[data-file-list] li', { hasText: 'three.pdf' }).dragTo(page.locator('[data-file-list] li', { hasText: 'one.pdf' }));
  expect(await names(page)).toEqual(['three.pdf', 'one.pdf', 'two.pdf']);
  await expect(status(page)).toHaveText('three.pdf is now number 1 of 3.');
});

test('a single file shows no move buttons', async ({ page }) => {
  await open(page);
  await choose(page, [pdf('only.pdf')]);
  await expect(page.locator('[data-move]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Remove only.pdf' })).toBeVisible();
});

test('previews come from the worker and show the image and page count', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await choose(page, [pdf('doc.pdf'), { name: 'pic.png', mimeType: 'image/png', buffer: Buffer.from(makePng(4, 4)) }]);
  const docRow = page.locator('[data-file-list] li', { hasText: 'doc.pdf' });
  const picRow = page.locator('[data-file-list] li', { hasText: 'pic.png' });
  await expect(docRow.locator('.file-pages')).toHaveText('1 page');
  await expect(picRow.locator('.file-thumb img')).toHaveAttribute('src', /^blob:/);
  expect(await picRow.locator('.file-thumb img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(4);
  // A preview survives reordering.
  await page.getByRole('button', { name: 'Move pic.png up' }).click();
  await expect(page.locator('[data-file-list] li').first().locator('.file-thumb img')).toBeVisible();
  await expectClean(page, w);
});

test('a preview that answers with the wrong kind of data is dropped', async ({ page }) => {
  await open(page);
  await choose(page, [pdf('junk.pdf'), pdf('fine.pdf')]);
  await expect(page.locator('[data-file-list] li', { hasText: 'fine.pdf' }).locator('.file-pages')).toHaveText('1 page');
  const junk = page.locator('[data-file-list] li', { hasText: 'junk.pdf' });
  await expect(junk.locator('.file-thumb img')).toHaveCount(0);
  await expect(junk.locator('.file-pages')).toHaveText('');
});

test('a preview that never finishes does not block the job', async ({ page }) => {
  await open(page);
  await choose(page, [pdf('hang.pdf'), pdf('next.pdf')]);
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible();
  await expect(page.locator('[data-downloads] li')).toHaveCount(2);
});

test('a file that is not an accepted type gets no preview', async ({ page }) => {
  await open(page);
  await choose(page, [{ name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('not an image at all') }]);
  await page.waitForTimeout(500);
  await expect(page.locator('.file-thumb img')).toHaveCount(0);
});

test('a slider shows its value, and an option shown only in one mode appears with that mode', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const slider = page.getByLabel('Level');
  await expect(slider).toHaveAttribute('type', 'range');
  await expect(page.locator('[data-slider-value]')).toHaveText('40 %');
  await slider.fill('73');
  await expect(page.locator('[data-slider-value]')).toHaveText('73 %');

  const keep = page.getByLabel('Bytes to keep');
  await expect(keep).toBeHidden();
  await mode(page, 'shrink');
  await expect(keep).toBeVisible();
  await mode(page, 'echo');
  await expect(keep).toBeHidden();
  await mode(page, 'shrink');
  await keep.fill('5');

  await choose(page, [pdf('a.pdf'), pdf('b.pdf')]);
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible();
  // The worker got the slider's value.
  await expect(page.locator('[data-metrics]')).toContainText('73');
  await expectClean(page, w);
});

test('several files back: each shows its saving, and Download all gives a ZIP of exactly those files', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await mode(page, 'shrink');
  await page.getByLabel('Bytes to keep').fill('8');
  // Two files with the same name: the list and the ZIP must keep both, with the same names.
  const a = pdf('same.pdf', 'first');
  const b = pdf('same.pdf', 'second ₹ हिन्दी');
  await choose(page, [a, b]);
  await run(page);

  const rows = page.locator('[data-downloads] li');
  await expect(rows).toHaveCount(2);
  await expect(rows.locator('a')).toHaveText(['Download same-echoed-by-desk.pdf', 'Download same-echoed-by-desk (2).pdf']);
  await expect(rows.nth(0).locator('.file-size')).toHaveText(/^8 bytes, was \d+ bytes, 9\d% smaller$/);

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download all as ZIP' }).click()]);
  expect(download.suggestedFilename()).toBe('echoed-by-desk.zip');
  const entries = unzipSync(new Uint8Array(await readFile((await download.path())!)));
  expect(Object.keys(entries).sort()).toEqual(['same-echoed-by-desk (2).pdf', 'same-echoed-by-desk.pdf']);
  expect(Buffer.from(entries['same-echoed-by-desk.pdf']!).equals(a.buffer.subarray(0, 8))).toBe(true);
  expect(Buffer.from(entries['same-echoed-by-desk (2).pdf']!).equals(b.buffer.subarray(0, 8))).toBe(true);
  await expectClean(page, w);
});

test('an emptied number box means its default, not its smallest value', async ({ page }) => {
  await open(page);
  await mode(page, 'shrink');
  // "Bytes to keep": smallest 1, default 10.
  await page.getByLabel('Bytes to keep').fill('');
  await choose(page, [pdf('a.pdf')]);
  await run(page);
  // One file: the sizes line says before and after, so the file shows only its own size, not the same numbers twice.
  await expect(page.locator('[data-sizes]')).toHaveText(/^\d+ bytes before, 10 bytes after/);
  await expect(page.locator('[data-downloads] li .file-size')).toHaveText('10 bytes');
});

test('one file back gets no ZIP button', async ({ page }) => {
  await open(page);
  await choose(page, [pdf()]);
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download all as ZIP' })).toHaveCount(0);
});

// The wait screen (docs/design/wait-screen.md).

test('the wait screen shows the stamp word, a fact and which file is being worked on', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await choose(page, [pdf('a.pdf'), pdf('b.pdf')]);
  await mode(page, 'slow');
  await run(page);
  const busy = page.locator('[data-stage="busy"]');
  await expect(busy).toBeVisible();
  await expect(busy.locator('.wait-stamp-pale')).toHaveText('ECHOED');
  await expect(busy.locator('[data-fact]:not([hidden])')).toHaveCount(1);
  await expect(busy.locator('[data-wait-text]')).toHaveText(/^File [12] of 2 · \d+%$/);
  await expect(status(page)).toHaveText(/Working on it: (25|50|75|100)%\./);
  // Real progress moves the line: it is never left at the start once progress is known.
  await expect
    .poll(() => busy.locator('[data-wait-line]').evaluate((el) => Number(getComputedStyle(el).strokeDashoffset.replace('px', ''))))
    .toBeLessThan(1000);
  // The pencil rocks on its tip while it writes, so the screen never looks frozen between steps.
  expect(await busy.locator('.pencil-hand').evaluate((el) => el.getAnimations().length)).toBe(1);
  await expect(page.locator('.stamp')).toBeVisible();
  await expect(busy).toBeHidden();
  await expectClean(page, w);
});

test('a job that ends within 400 ms never shows the wait screen, and focus stays on the button', async ({ page }) => {
  await open(page);
  await choose(page, [pdf()]);
  await page.evaluate(() => {
    const busy = document.querySelector<HTMLElement>('[data-stage="busy"]')!;
    const seen = { busy: false, body: false };
    (window as unknown as { __seen: typeof seen }).__seen = seen;
    new MutationObserver(() => {
      if (!busy.hidden) seen.busy = true;
    }).observe(busy, { attributes: true });
    document.addEventListener('focusout', () => setTimeout(() => {
      if (document.activeElement === document.body) seen.body = true;
    }));
  });
  await run(page);
  await expect(page.locator('.stamp')).toBeVisible();
  const seen = await page.evaluate(() => (window as unknown as { __seen: { busy: boolean; body: boolean } }).__seen);
  expect(seen).toEqual({ busy: false, body: false });
  await expect(page.locator('[data-result-heading]')).toBeFocused();
});

test('focus stays on the run button until the wait screen shows, then moves to Cancel', async ({ page }) => {
  await open(page);
  await choose(page, [pdf()]);
  await mode(page, 'slow');
  const button = page.getByRole('button', { name: 'Echo files' });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
});

test('facts can be paused and picked, and keyboard users reach every control', async ({ page }) => {
  await open(page);
  await choose(page, [pdf()]);
  await mode(page, 'hang');
  await run(page);
  const busy = page.locator('[data-stage="busy"]');
  await expect(busy).toBeVisible();
  const pause = busy.locator('[data-facts-pause]');
  await expect(pause).toHaveAccessibleName('Pause facts');
  await expect(pause.locator('.icon-pause')).toBeVisible();
  await pause.click();
  await expect(pause).toHaveAccessibleName('Play facts');
  await expect(pause.locator('.icon-play')).toBeVisible();
  await expect(pause.locator('.icon-pause')).toBeHidden();
  await pause.click();
  await expect(pause).toHaveAccessibleName('Pause facts');

  const dots = busy.locator('[data-fact-dot]');
  const n = await dots.count();
  expect(n).toBeGreaterThan(1);
  await dots.nth(n - 1).click();
  await expect(dots.nth(n - 1)).toHaveAttribute('aria-current', 'true');
  await expect(busy.locator(`[data-fact="${n - 1}"]`)).toBeVisible();
  await expect(busy.locator('[data-fact]:not([hidden])')).toHaveCount(1);
  await expect(pause).toHaveAccessibleName('Play facts');
  await expect(dots.nth(n - 1)).toHaveAccessibleName(`Fact ${n} of ${n}`);

  // Tab order: Pause, the dots, then Cancel.
  await pause.focus();
  for (let i = 0; i < n; i++) {
    await page.keyboard.press('Tab');
    await expect(dots.nth(i)).toBeFocused();
  }
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(status(page)).toHaveText('Stopped. Nothing was saved.');
});

test('with reduced motion nothing on the wait screen animates', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const w = window as unknown as { __raf: number };
    w.__raf = 0;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      w.__raf++;
      return raf(cb);
    };
  });
  await open(page);
  await choose(page, [pdf()]);
  await mode(page, 'slow');
  await run(page);
  const busy = page.locator('[data-stage="busy"]');
  await expect(busy).toBeVisible();
  await expect(busy.locator('[data-wait-pencil]')).toBeHidden();
  // Facts start paused: they do not change on their own.
  await expect(busy.locator('[data-facts-pause]')).toHaveAccessibleName('Play facts');
  await expect(status(page)).toHaveText(/Working on it: (25|50|75|100)%\./);
  const live = await page.evaluate(() => ({
    animations: document.getAnimations().length,
    raf: (window as unknown as { __raf: number }).__raf,
  }));
  expect(live).toEqual({ animations: 0, raf: 0 });
  await expect(page.locator('.stamp')).toBeVisible();
});

test('a long stamp word fits the wait screen on a 320px phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await choose(page, [pdf()]);
  await mode(page, 'hang');
  await run(page);
  const busy = page.locator('[data-stage="busy"]');
  await expect(busy).toBeVisible();
  // Planned stamps run up to 11 letters (WATERMARKED); scripts/tools.ts allows 14.
  for (const word of ['WATERMARKED', 'ABCDEFGHIJKLMN']) {
    const fits = await busy.evaluate((stage, word) => {
      const stamp = stage.querySelector<HTMLElement>('[data-wait-stamp]')!;
      stamp.querySelector<HTMLElement>('.wait-stamp-pale')!.textContent = word;
      stamp.querySelector<HTMLElement>('[data-wait-ink]')!.dataset.word = word;
      stamp.style.setProperty('--len', String(word.length));
      const box = stamp.getBoundingClientRect();
      const area = stage.getBoundingClientRect();
      return box.left >= area.left && box.right <= area.right && document.documentElement.scrollWidth <= window.innerWidth;
    }, word);
    expect(fits, word).toBe(true);
  }
  await page.getByRole('button', { name: 'Cancel' }).click();
});

test('on a 320px and a 360px phone the result stamp never covers "Your result", even with a long word', async ({ page }) => {
  const w = await watch(page);
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 640 });
    await open(page);
    await choose(page, [pdf()]);
    await run(page);
    await expect(page.locator('.stamp')).toBeVisible();
    // Measured where the stamp lands, after it has been pressed down.
    await page.locator('.stamp').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    for (const word of ['ECHOED', 'COMPRESSED', 'WATERMARKED', 'ABCDEFGHIJKLMN']) {
      const clear = await page.locator('[data-stage="result"]').evaluate((stage, word) => {
        const stamp = stage.querySelector<HTMLElement>('.stamp')!;
        stamp.textContent = word;
        const heading = stage.querySelector<HTMLElement>('[data-result-heading]')!;
        // The text itself, not the heading's full-width box.
        const range = document.createRange();
        range.selectNodeContents(heading);
        const text = range.getBoundingClientRect();
        const s = stamp.getBoundingClientRect();
        const apart = s.bottom <= text.top || s.top >= text.bottom || s.left >= text.right || s.right <= text.left;
        return apart && s.left >= 0 && s.right <= window.innerWidth && document.documentElement.scrollWidth <= window.innerWidth;
      }, word);
      expect(clear, `${width}px ${word}`).toBe(true);
    }
  }
  await expectClean(page, w);
});

test('a picture result gets a preview that the browser can show; other files get none', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await choose(page, [
    { name: 'dot.png', mimeType: 'image/png', buffer: Buffer.from(makePng(4, 3)) },
    pdf('doc.pdf'),
  ]);
  await run(page);
  const img = page.locator('[data-downloads] img.result-preview');
  await expect(img).toHaveCount(1);
  await expect(img).toHaveAttribute('alt', 'Preview of dot-echoed-by-desk.png');
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(4);
  // Shown once drawn, never as an empty box before that.
  await expect(img).toBeVisible();
  await expectClean(page, w);
});

// With a file chosen, the file comes first and the work right after it (docs/design/file-loaded.md).

const intake = (page: Page) => page.locator('[data-intake]');

/** Drops made-up files, as from the desktop, on an element. */
async function drop(page: Page, target: string, names: string[]) {
  const data = await page.evaluateHandle((names) => {
    const dt = new DataTransfer();
    for (const n of names) dt.items.add(new File(['%PDF-1.7 made up'], n, { type: 'application/pdf' }));
    return dt;
  }, names);
  await page.locator(target).first().dispatchEvent('dragover', { dataTransfer: data });
  await expect(intake(page)).toHaveAttribute('data-over', 'true');
  await page.locator(target).first().dispatchEvent('drop', { dataTransfer: data });
  await expect(intake(page)).not.toHaveAttribute('data-over');
}

test('a chosen file turns the big drop zone into a small card, and the options move up; Remove brings it back', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const options = page.locator('fieldset.options');
  const top = async () => (await options.boundingBox())!.y;
  await expect(intake(page)).not.toHaveAttribute('data-filled');
  await expect(page.locator('.dropzone-hint')).toBeVisible();
  await expect(page.locator('[data-intake-tag]')).toBeHidden();
  const before = await top();

  await choose(page, [pdf('one.pdf')]);
  await expect(page.locator('[data-intake-tag]')).toHaveText('1 file');
  await expect(page.locator('.dropzone-hint')).toBeHidden();
  await expect(page.locator('label[for="file-input"]')).toHaveText('Add more files');
  // The file's own row is there too, and still the options are higher up than with the empty drop zone.
  expect(await top()).toBeLessThan(before);
  // This tool takes several files, so its limits stay in sight.
  await expect(page.locator('.limits')).toBeVisible();
  // Only files from the home page get the ink line.
  await expect(intake(page).locator('.wait-frame')).toBeHidden();

  await choose(page, [pdf('two.pdf')]);
  await expect(page.locator('[data-intake-tag]')).toHaveText('2 files');

  await page.getByRole('button', { name: 'Remove one.pdf' }).click();
  await page.getByRole('button', { name: 'Remove two.pdf' }).click();
  await expect(intake(page)).not.toHaveAttribute('data-filled');
  await expect(page.locator('label[for="file-input"]')).toHaveText('Choose files');
  await expect(page.locator('.dropzone-hint')).toBeVisible();
  await expect(page.locator('[data-file-input]')).toBeFocused();
  expect(await top()).toBe(before);
  await expectClean(page, w);
});

test('the small card stays after Cancel, and Start again brings the big drop zone back', async ({ page }) => {
  await open(page);
  await choose(page, [pdf()]);
  await mode(page, 'slow');
  await run(page);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('[data-intake-tag]')).toBeVisible();
  await mode(page, 'echo');
  await run(page);
  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(intake(page)).not.toHaveAttribute('data-filled');
  await expect(page.locator('[data-file-input]')).toBeFocused();
});

test('removing the file an error is about clears the error', async ({ page }) => {
  await open(page);
  await choose(page, [{ name: 'empty.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(0) }]);
  await run(page);
  await expect(error(page)).toContainText('empty.pdf');
  await page.getByRole('button', { name: 'Remove empty.pdf' }).click();
  await expect(error(page)).toHaveText('');
});

test('files can be dropped anywhere on the small card', async ({ page }) => {
  await open(page);
  await drop(page, '[data-dropzone]', ['one.pdf']);
  expect(await names(page)).toEqual(['one.pdf']);
  await drop(page, '[data-file-list] li', ['two.pdf']);
  expect(await names(page)).toEqual(['one.pdf', 'two.pdf']);
});

test('dragging a row or a thumbnail of this page onto the card adds no file', async ({ page }) => {
  await open(page);
  await choose(page, [pdf('one.pdf'), { name: 'pic.png', mimeType: 'image/png', buffer: Buffer.from(makePng(4, 4)) }]);
  const thumb = page.locator('[data-file-list] .file-thumb img').last();
  await expect(thumb).toBeVisible();
  await expect(thumb).toHaveAttribute('draggable', 'false');
  await page.locator('[data-file-list] li', { hasText: 'pic.png' }).dragTo(page.locator('[data-intake-tag]'));
  expect(await names(page)).toEqual(['one.pdf', 'pic.png']);

  // Browsers hand over a dragged picture as a file. A drag that starts on this page is never a new file.
  await page.evaluate(() => {
    const card = document.querySelector('[data-intake]')!;
    const dt = new DataTransfer();
    dt.items.add(new File(['x'], 'thumb.png', { type: 'image/png' }));
    card.dispatchEvent(new DragEvent('dragstart', { bubbles: true }));
    card.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  });
  expect(await names(page)).toEqual(['one.pdf', 'pic.png']);
  // And the next drop from outside works.
  await drop(page, '[data-intake-tag]', ['later.pdf']);
  expect(await names(page)).toEqual(['one.pdf', 'pic.png', 'later.pdf']);
});

test('the small card fits a 320px phone, long names included', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await choose(page, [pdf(`${'बहुत-लंबा-नाम-₹'.repeat(8)}.pdf`), pdf(`${'x'.repeat(120)}.pdf`)]);
  await expect(page.locator('[data-intake-tag]')).toHaveText('2 files');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
