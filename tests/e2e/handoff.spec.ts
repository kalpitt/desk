import { expect, test, type Page } from '@playwright/test';
import { makePdf } from '../fixtures/hostile.ts';
import { expectClean, watch } from './helpers.ts';

// Files chosen on the home page reach the tool the user picks, so nobody chooses the same file twice
// (src/shell/handoff.ts). They pass through IndexedDB on the device and are deleted once the tool takes them.
// All files are made up (AGENTS.md rule 3).

type Upload = { name: string; mimeType: string; buffer: Buffer };
const pdf = (name: string, text: string): Upload => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(makePdf(text)) });

async function home(page: Page, files: Upload[]) {
  await page.goto('/');
  await page.locator('[data-home-input]').setInputFiles(files);
  await expect(page.locator('[data-home-card]')).toHaveAttribute('data-state', 'ready');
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
