import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { makePdf } from '../fixtures/hostile.ts';
import { photo, storedPng } from '../support/images.ts';
import { expectClean, watch } from './helpers.ts';

// Files chosen on the home page reach the tool the user picks, so nobody chooses the same file twice
// (src/shell/handoff.ts). They pass through IndexedDB on the device and are deleted once the tool takes them.
// All files are made up (AGENTS.md rule 3).

type Upload = { name: string; mimeType: string; buffer: Buffer };
const png: Upload = { name: 'फोटो ₹.png', mimeType: 'image/png', buffer: Buffer.from(storedPng(photo(64, 48))) };
const pdf = (name: string, text: string): Upload => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(makePdf(text)) });

async function home(page: Page, files: Upload[]) {
  await page.goto('/');
  await page.locator('[data-home-input]').setInputFiles(files);
  await expect(page.locator('[data-home-card]')).toHaveAttribute('data-state', 'ready');
}

async function openTool(page: Page, name: string, path: string) {
  await page.locator('.card', { hasText: name }).getByRole('link').click();
  await page.waitForURL((u) => u.pathname === path);
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  // The mark in the address is gone, so a reload or a visit from history does not look for files again.
  expect(new URL(page.url()).hash).toBe('');
}

/** What is left in the hand-off store: null when the database or the record is gone. */
function stored(page: Page): Promise<string | null> {
  return page.evaluate(async () => {
    const names = await indexedDB.databases();
    if (!names.some((d) => d.name === 'desk-handoff')) return null;
    return new Promise<string | null>((resolve, reject) => {
      const r = indexedDB.open('desk-handoff', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('pending');
      r.onerror = () => reject(r.error);
      r.onsuccess = () => {
        const get = r.result.transaction('pending').objectStore('pending').get('files');
        get.onsuccess = () => {
          r.result.close();
          const v = get.result as { slug: string } | undefined;
          resolve(v ? v.slug : null);
        };
        get.onerror = () => reject(get.error);
      };
    });
  });
}

test('a picture dropped on the home page is already chosen in Compress image, and compresses', async ({ page }) => {
  const w = await watch(page);
  await home(page, [png]);
  await openTool(page, 'Compress image', '/compress-image');
  await expect(page.locator('[data-file-list] li')).toHaveCount(1);
  await expect(page.locator('[data-file-list]')).toContainText('फोटो ₹.png');
  await expect(page.locator('[data-error]')).toHaveText('');
  expect(await stored(page)).toBeNull();
  await page.getByRole('button', { name: 'Compress images' }).click();
  await expect(page.locator('.stamp')).toHaveText('COMPRESSED', { timeout: 60_000 });
  await expect(page.getByRole('link', { name: /^Download फोटो ₹-compressed-by-desk\./ })).toBeVisible();

  // A reload starts empty, without a message: the files were taken once and deleted.
  // Let the fonts for the result (₹ in bold) finish loading first: Firefox reports a font download cut off by the
  // reload as a console error.
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.reload();
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('[data-file-list] li')).toHaveCount(0);
  await expect(page.locator('[data-error]')).toHaveText('');
  await expectClean(page, w);
});

test('several PDFs go to Merge PDF together, in order, and merge', async ({ page }) => {
  const w = await watch(page);
  await home(page, [pdf('first.pdf', 'One'), pdf('दूसरा.pdf', 'Two')]);
  await expect(page.locator('[data-home-status]')).toHaveText(/^2 files are ready\. \d+ tools can open them\.$/);
  // Tools that take one file at a time are not offered for two files. Merge PDF is the main action, on the file card.
  await expect(page.locator('[data-card-tools]')).not.toContainText('Split PDF');
  await page.locator('.open-item-main').getByRole('link', { name: /Merge PDF/ }).click();
  await page.waitForURL((u) => u.pathname === '/merge-pdf');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('[data-file-list] li')).toHaveText([/first\.pdf/, /दूसरा\.pdf/]);
  await page.getByRole('button', { name: 'Merge PDFs' }).click();
  await expect(page.locator('.stamp')).toHaveText('MERGED', { timeout: 60_000 });
  await expectClean(page, w);
});

test('one PDF in Merge PDF waits for a second file without an error', async ({ page }) => {
  const w = await watch(page);
  await home(page, [pdf('only.pdf', 'One')]);
  await openTool(page, 'Merge PDF', '/merge-pdf');
  await expect(page.locator('[data-file-list] li')).toHaveCount(1);
  await expect(page.locator('[data-error]')).toHaveText('');
  // Adding is the next step, so the card says so and the chooser is still the main button.
  await expect(page.locator('[data-intake-more]')).toHaveText('Add at least 1 more file.');
  await expect(page.locator('[data-status]')).toHaveText('1 file chosen. Add at least 1 more file.');
  await expect(page.locator('label[for="file-input"]')).toHaveClass(/button-primary/);
  await page.locator('[data-file-input]').setInputFiles([pdf('two.pdf', 'Two')]);
  await expect(page.locator('[data-file-list] li')).toHaveCount(2);
  await expect(page.locator('[data-intake-more]')).toBeHidden();
  await expect(page.locator('label[for="file-input"]')).not.toHaveClass(/button-primary/);
  await expectClean(page, w);
});

test('a picture from the home page is shown first in Crop image, with the crop box in view without scrolling', async ({ page }) => {
  const w = await watch(page);
  await home(page, [{ ...png, buffer: Buffer.from(storedPng(photo(640, 480))) }]);
  await openTool(page, 'Crop image', '/crop-image');
  const card = page.locator('[data-intake]');
  await expect(page.locator('label[for="file-input"]')).toHaveText('Replace file');
  // Just the file: no extra words about where it came from (Kalpit, 14 Dec).
  await expect(card).not.toContainText('home page');
  await expect(page.locator('.dropzone-hint')).toBeHidden();
  await expect(card.locator('.wait-frame')).toBeVisible();
  await expect(page.locator('[data-region-stage] img')).toBeInViewport();
  // Both pictures of the first file have finished loading. Replacing a picture while it still loads makes WebKit
  // log its cancelled blob: load as a console error, which is noise, not a fault of the page.
  await expect(page.locator('[data-region-stage] img')).toHaveJSProperty('complete', true);
  await expect(page.locator('[data-file-list] .file-thumb img')).toHaveJSProperty('complete', true);

  // A file chosen here takes its place, and the ink line goes with the old one.
  await page.locator('[data-file-input]').setInputFiles([{ ...png, name: 'other.png' }]);
  await expect(page.locator('[data-file-list] li')).toHaveText([/other\.png/]);
  await expect(card.locator('.wait-frame')).toBeHidden();
  await expectClean(page, w);
});

test('while files are on their way the page does not ask for them, and a file chosen meanwhile wins', async ({ page }) => {
  // Storage that answers late: the tool page waits for window.__go before the database opens.
  await page.addInitScript(() => {
    if (location.hash !== '#from-home') return;
    const open = indexedDB.open.bind(indexedDB);
    const late = { onsuccess: null, onerror: null, onupgradeneeded: null } as Record<string, unknown>;
    IDBFactory.prototype.open = () => late as unknown as IDBOpenDBRequest;
    (window as unknown as { __go: () => void }).__go = () => {
      const r = open('desk-handoff', 1);
      r.onsuccess = () => {
        late.result = r.result;
        (late.onsuccess as () => void)();
      };
    };
  });
  await home(page, [png]);
  await page.locator('.card', { hasText: 'Crop image' }).getByRole('link').click();
  await page.waitForURL((u) => u.pathname === '/crop-image');
  // An empty card waits for the file: nothing to read, nothing asking for a file.
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-arriving', '');
  await expect(page.locator('[data-intake]')).toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('.dropzone')).toBeHidden();
  await expect(page.locator('[data-region-empty]')).toBeHidden();
  await page.locator('[data-file-input]').setInputFiles([{ ...png, name: 'newer.png' }]);
  await page.evaluate(() => (window as unknown as { __go: () => void }).__go());
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('[data-file-list] li')).toHaveText([/newer\.png/]);
  await expect(page.locator('[data-tool-shell]')).not.toHaveAttribute('data-arriving', '');
  await expect(page.locator('[data-error]')).toHaveText('');
});

test('a tool opened with a file from the home page never draws the empty drop zone first', async ({ page }) => {
  const w = await watch(page);
  await home(page, [png]);
  // Hold the tool's own script, as a slow phone would: the page is drawn before ToolShell runs.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/assets\/tool-crop-image-[^/]*\.js$/, async (route) => {
    await held;
    await route.continue();
  });
  await page.locator('.card', { hasText: 'Crop image' }).getByRole('link').click();
  // The held script keeps the page from finishing its load, so wait for the address only.
  await page.waitForURL((u) => u.pathname === '/crop-image', { waitUntil: 'commit' });
  const card = page.locator('[data-intake]');
  await expect(card).toBeVisible();
  await expect(page.locator('[data-tool-shell]')).not.toHaveAttribute('data-settled', '');
  await expect(page.locator('.dropzone')).toBeHidden();
  await expect(page.locator('[data-region-empty]')).toBeHidden();
  const waiting = (await card.boundingBox())!.height;
  release();
  await expect(page.locator('[data-file-list] li')).toHaveCount(1);
  // The waiting card is the size of the file card, so nothing jumps when the file lands.
  expect(Math.abs((await card.boundingBox())!.height - waiting)).toBeLessThanOrEqual(8);
  await expectClean(page, w);
});

test('a tool page opened on its own shows the drop zone at once', async ({ page }) => {
  await page.route(/\/assets\/tool-crop-image-[^/]*\.js$/, (route) => route.abort());
  await page.goto('/crop-image');
  await expect(page.locator('.dropzone-hint')).toBeVisible();
});

test('with reduced motion the ink line round a file from the home page is there without moving', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await home(page, [png]);
  await openTool(page, 'Crop image', '/crop-image');
  const line = page.locator('[data-intake] .wait-line');
  await expect(line).toBeVisible();
  expect(await line.evaluate((el) => [getComputedStyle(el).animationName, parseFloat(getComputedStyle(el).strokeDashoffset)])).toEqual(['none', 0]);
});

test('a file the tool cannot open is reported as soon as the tool opens', async ({ page }) => {
  const w = await watch(page);
  // No tool opens GIF files; picking one from the directory still carries the file and says why it will not do.
  await home(page, [{ name: 'anim.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a\x01\x00\x01\x00', 'latin1') }]);
  await openTool(page, 'Compress image', '/compress-image');
  await expect(page.locator('[data-error]')).toContainText('anim.gif');
  await expectClean(page, w);
});

test('a text file goes into the Word counter box and is counted', async ({ page }) => {
  const w = await watch(page);
  await home(page, [{ name: 'नोट्स.txt', mimeType: 'text/plain', buffer: Buffer.from('Five words cost ₹500 here.') }]);
  await openTool(page, 'Word counter', '/word-counter');
  await expect(page.getByLabel('Your text')).toHaveValue('Five words cost ₹500 here.');
  await expect(page.locator('[data-status]')).toHaveText('The text of नोट्स.txt is in the box.');
  await expect(page.locator('[data-metrics] dd').first()).toHaveText('5');
  await expectClean(page, w);
});

test('any file goes to Hash generator as its file, hashed exactly like Node', async ({ page }) => {
  const w = await watch(page);
  const bytes = Buffer.from(Array.from({ length: 50_000 }, (_, i) => (i * 7) % 256));
  await home(page, [{ name: 'setup.bin', mimeType: 'application/octet-stream', buffer: bytes }]);
  await openTool(page, 'Hash generator', '/hash-generator');
  await expect(page.locator('[data-text-output]')).toHaveValue(new RegExp(`SHA-256: ${createHash('sha256').update(bytes).digest('hex')}`));
  await expectClean(page, w);
});

test('generators and plain links are left alone', async ({ page }) => {
  const w = await watch(page);
  // Without a chosen file, a card is an ordinary link.
  await page.goto('/');
  await page.locator('.card', { hasText: 'Compress image' }).getByRole('link').click();
  await page.waitForURL((u) => u.pathname === '/compress-image' && u.hash === '');
  // A generator takes no files, so nothing is stored for it.
  await home(page, [{ name: 'anim.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a\x01\x00\x01\x00', 'latin1') }]);
  await page.locator('.card', { hasText: 'UUID generator' }).getByRole('link').click();
  await page.waitForURL((u) => u.pathname === '/uuid-generator' && u.hash === '');
  await expect(page.locator('[data-error]')).toHaveText('');
  expect(await stored(page)).toBeNull();
  await expectClean(page, w);
});

test('opening a tool with the mark but no files says to choose them again', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/compress-image#from-home');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('[data-error]')).toHaveText(/did not reach this page.*Choose the file again here\./);
  expect(new URL(page.url()).hash).toBe('');
  await expectClean(page, w);
});

test('when the browser blocks storage, the tool says to choose the file again', async ({ page }) => {
  const w = await watch(page);
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }));
  await home(page, [png]);
  await openTool(page, 'Compress image', '/compress-image');
  await expect(page.locator('[data-file-list] li')).toHaveCount(0);
  await expect(page.locator('[data-error]')).toHaveText(/did not reach this page/);
  // The big drop zone is back, so there is a clear way to choose it again.
  await expect(page.locator('.dropzone-hint')).toBeVisible();
  await expectClean(page, w);
});

test('when the browser refuses files in storage, their bytes are passed instead', async ({ page }) => {
  const w = await watch(page);
  // What WebKit does in private windows: storing a File fails, storing bytes works.
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
      const files = (value as { files?: unknown[] } | null)?.files;
      if (files?.some((f) => f instanceof File)) throw new DOMException('Files are not stored here', 'DataCloneError');
      return put.call(this, value, key);
    };
  });
  await home(page, [pdf('first.pdf', 'One'), pdf('दूसरा.pdf', 'Two')]);
  await openTool(page, 'Merge PDF', '/merge-pdf');
  await expect(page.locator('[data-file-list] li')).toHaveText([/first\.pdf/, /दूसरा\.pdf/]);
  await page.getByRole('button', { name: 'Merge PDFs' }).click();
  await expect(page.locator('.stamp')).toHaveText('MERGED', { timeout: 60_000 });
  expect(await stored(page)).toBeNull();
  await expectClean(page, w);
});

/** Put a record in the hand-off store directly, `ageMs` old, as bytes (which every browser stores, private or not). */
function seed(page: Page, slug: string, ageMs: number): Promise<void> {
  return page.evaluate(
    ({ slug, ageMs }) =>
      new Promise<void>((resolve, reject) => {
        const r = indexedDB.open('desk-handoff', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('pending');
        r.onerror = () => reject(r.error);
        r.onsuccess = () => {
          const tx = r.result.transaction('pending', 'readwrite');
          tx.objectStore('pending').put({ slug, at: Date.now() - ageMs, files: [{ name: 'x.png', type: 'image/png', lastModified: 0, bytes: new ArrayBuffer(1) }] }, 'files');
          tx.oncomplete = () => {
            r.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { slug, ageMs },
  );
}

test('files left for another tool stay while fresh, and old ones are cleared by the next page', async ({ page }) => {
  const w = await watch(page);
  await page.goto('/');
  // Left for Compress image, whose page has not loaded yet (another tab, a slow connection).
  await seed(page, 'compress-image', 1000);
  // Another tool opened with the mark does not take or delete them.
  await page.goto('/resize-image#from-home');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('[data-file-list] li')).toHaveCount(0);
  expect(await stored(page)).toBe('compress-image');

  // Older than two minutes: the home page deletes them when it loads.
  await seed(page, 'compress-image', 3 * 60_000);
  await page.goto('/');
  await expect.poll(() => stored(page)).toBeNull();

  // And the right tool does not take old files either.
  await seed(page, 'compress-image', 3 * 60_000);
  await page.goto('/compress-image#from-home');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('[data-file-list] li')).toHaveCount(0);
  await expect(page.locator('[data-error]')).toHaveText(/did not reach this page/);
  expect(await stored(page)).toBeNull();
  await expectClean(page, w);
});
