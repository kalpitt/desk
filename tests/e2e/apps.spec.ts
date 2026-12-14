import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { makePdf } from '../fixtures/hostile.ts';
import { photo, storedPng } from '../support/images.ts';
import { sniff } from '../../src/shell/sniff.ts';
import { pdfWithText } from '../support/pdf-text.ts';
import { expectClean, watch } from './helpers.ts';

// Installable apps (src/app/): the install offer, and installed apps working with no internet.
// Installing is simulated with the browser's own "appinstalled" event, which is what the page listens for; the
// service worker, its cache and the offline runs are all real. Files are made up (AGENTS.md rule 3).

interface Plan {
  version: string;
  shared: string[];
  apps: Record<string, string[]>;
  offlinePage: string;
}

/** The list of files the service worker saves, read from the built dist/sw.js. */
function plan(): Plan {
  const sw = readFileSync('dist/sw.js', 'utf8');
  const start = sw.indexOf('{version:"');
  let depth = 0;
  let end = start;
  for (; end < sw.length; end++) {
    if (sw[end] === '{') depth++;
    if (sw[end] === '}' && --depth === 0) break;
  }
  // esbuild writes the plan as a JavaScript object literal with unquoted keys; quote them to read it as JSON.
  const literal = sw.slice(start, end + 1).replace(/([{,])([A-Za-z_$][\w$]*):/g, '$1"$2":');
  return JSON.parse(literal) as Plan;
}

/** Acts as if the user installed this page's app, then waits until the service worker has saved it. */
async function install(page: Page, app: string) {
  await page.evaluate(() => dispatchEvent(new Event('appinstalled')));
  await expect
    .poll(
      () =>
        page.evaluate(async (name) => {
          const res = await (await caches.open('desk-saved')).match('/__desk-saved');
          const saved = res ? ((await res.json()) as string[]) : [];
          return saved.includes(name) && navigator.serviceWorker.controller !== null;
        }, app),
      { timeout: 60_000 },
    )
    .toBe(true);
}

async function ready(page: Page) {
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

/**
 * Whether the offline tests run in this browser. Kalpit decided (13 Dec) to leave them out in Firefox: Playwright's
 * setOffline puts Firefox in "Work Offline" mode, which fails page loads before a service worker can answer, unlike
 * a device with no network (Playwright documents service workers for Chromium). Desktop Firefox cannot install apps.
 * Chromium, the phone run and WebKit run every offline test.
 */
function offlineTestable(browserName: string): boolean {
  return browserName !== 'firefox';
}

async function offline(context: BrowserContext, page: Page, path: string) {
  await context.setOffline(true);
  // A fresh load, even when only the #mark differs from the page already open.
  await page.goto('about:blank');
  return page.goto(path);
}

test.describe('the install offer', () => {
  /** A stand-in for the browser's install prompt (Chrome and Edge fire it when a page can be installed). */
  const firePrompt = (page: Page) =>
    page.evaluate(() => {
      const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt(): Promise<void>; userChoice: Promise<unknown> };
      (window as unknown as { __prompted: number }).__prompted = 0;
      e.prompt = async () => {
        (window as unknown as { __prompted: number }).__prompted++;
      };
      e.userChoice = Promise.resolve({ outcome: 'accepted' });
      dispatchEvent(e);
    });

  test('appears only after the tool has been used, and opens the browser prompt', async ({ page }) => {
    const w = await watch(page);
    await page.goto('/word-counter');
    await ready(page);
    await firePrompt(page);
    const offer = page.getByRole('complementary', { name: 'Install as an app' });
    await expect(offer).toBeHidden();
    await page.getByLabel('Your text').fill('Two words');
    await expect(page.locator('[data-metrics] dd').first()).toHaveText('2');
    await expect(offer).toBeVisible();
    await expect(offer).toContainText('Use Word counter often?');
    await expect(offer).toContainText('Works without internet once installed');
    await offer.getByRole('button', { name: 'Install app' }).click();
    expect(await page.evaluate(() => (window as unknown as { __prompted: number }).__prompted)).toBe(1);
    // Answered in the browser's own box: the offer goes away.
    await expect(offer).toBeHidden();
    await expectClean(page, w);
  });

  test('Not now keeps it away for that tool, also after a reload, but not for other tools', async ({ page }) => {
    const w = await watch(page);
    await page.goto('/word-counter');
    await ready(page);
    await firePrompt(page);
    await page.getByLabel('Your text').fill('Two words');
    const offer = page.getByRole('complementary', { name: 'Install as an app' });
    await offer.getByRole('button', { name: 'Not now' }).click();
    await expect(offer).toBeHidden();
    const until = Number(await page.evaluate(() => localStorage.getItem('desk-install-later:word-counter')));
    expect(until - Date.now()).toBeGreaterThan(29 * 24 * 60 * 60 * 1000);
    expect(until - Date.now()).toBeLessThanOrEqual(30 * 24 * 60 * 60 * 1000);

    await page.reload();
    await ready(page);
    await firePrompt(page);
    await page.getByLabel('Your text').fill('Three words now');
    await expect(page.locator('[data-metrics] dd').first()).toHaveText('3');
    await expect(offer).toBeHidden();

    // The close button does the same, and another tool still offers itself.
    await page.goto('/case-converter');
    await ready(page);
    await firePrompt(page);
    await page.getByLabel('Your text').fill('Some text');
    await expect(offer).toBeVisible();
    await offer.getByRole('button', { name: 'Close' }).click();
    await expect(offer).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('desk-install-later:case-converter'))).not.toBeNull();
    await expectClean(page, w);
  });

  test("a generator's own first result is not a use; pressing its button is", async ({ page }) => {
    const w = await watch(page);
    await page.goto('/password-generator');
    await ready(page);
    await firePrompt(page);
    const offer = page.getByRole('complementary', { name: 'Install as an app' });
    await expect(page.locator('[data-text-output]')).not.toHaveValue('');
    await expect(offer).toBeHidden();
    await page.getByRole('button', { name: /^Make/ }).click();
    await expect(offer).toBeVisible();
    await expectClean(page, w);
  });

  test('stays hidden where the browser cannot install, even after use', async ({ page }) => {
    const w = await watch(page);
    await page.goto('/word-counter');
    await ready(page);
    await page.getByLabel('Your text').fill('Two words');
    await expect(page.locator('[data-metrics] dd').first()).toHaveText('2');
    // No install prompt came, and this is not Safari: there is nothing to offer.
    const manual = await page.evaluate(() => /iPhone|iPad|Version\/[\d.]+ Safari\//.test(navigator.userAgent) && !/Chrome/.test(navigator.userAgent));
    if (!manual) await expect(page.getByRole('complementary', { name: 'Install as an app' })).toBeHidden();
    await expectClean(page, w);
  });
});

test.describe('on an iPhone', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });

  test('says how to add the tool to the Home Screen, with no button', async ({ page }) => {
    const w = await watch(page);
    await page.goto('/word-counter');
    await ready(page);
    await page.getByLabel('Your text').fill('Two words');
    const offer = page.getByRole('complementary', { name: 'Install as an app' });
    await expect(offer).toContainText('Add it to your Home Screen.');
    await expect(offer.getByRole('listitem')).toHaveText(["Tap Share in Safari's toolbar", 'Choose Add to Home Screen']);
    await expect(offer).toContainText('Then open Word counter once from there while you are online. After that it works without internet.');
    await expect(offer.getByRole('button', { name: 'Install app' })).toBeHidden();
    await expect(offer.getByRole('button', { name: 'Not now' })).toBeVisible();
    await expectClean(page, w);
  });
});

test.describe("inside Instagram's own browser", () => {
  test.use({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 360.0.0.0.0 Android' });

  test('says to open the page in a browser, with no install button', async ({ page }) => {
    const w = await watch(page);
    await page.goto('/word-counter');
    await ready(page);
    await page.getByLabel('Your text').fill('Two words');
    const offer = page.getByRole('complementary', { name: 'Install as an app' });
    await expect(offer).toContainText('Open this page in your browser to install it.');
    await expect(offer).toContainText('open this page in Chrome or Safari');
    await expect(offer.getByRole('button', { name: 'Install app' })).toBeHidden();
    await expect(offer.getByRole('listitem')).toHaveCount(0);
    await expectClean(page, w);
  });
});

/** Waits until the page has fetched, in the background, every code file its tool runs with (src/app/app.ts). */
async function warmedUp(page: Page, tool: string) {
  const list = (await (await page.request.get(`/apps/${tool}.code.json`)).json()) as string[];
  expect(list.some((f) => f.includes(`worker-${tool}`))).toBe(true);
  await expect
    .poll(
      () =>
        page.evaluate((files) => {
          const done = new Set(performance.getEntriesByType('resource').filter((e) => (e as PerformanceResourceTiming).responseEnd > 0).map((e) => new URL(e.name).pathname));
          return files.filter((f) => !done.has(f));
        }, list),
      { timeout: 30_000 },
    )
    .toEqual([]);
}

/** watch() without routing: other hosts, console errors and CSP violations, for expectClean. */
async function listen(page: Page): Promise<Awaited<ReturnType<typeof watch>>> {
  const w = { external: [] as string[], consoleErrors: [] as string[], cspViolations: [] as string[] };
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      (window as unknown as { __csp: string[] }).__csp ??= [];
      (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (url.hostname !== '127.0.0.1' && url.protocol !== 'blob:' && url.protocol !== 'data:') w.external.push(url.href);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') w.consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => w.consoleErrors.push(e.message));
  return w;
}

const twoPdfs = [
  { name: 'one.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makePdf('Tab one')) },
  { name: 'two.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makePdf('Tab two')) },
];

test.describe('in a browser tab, not installed', () => {
  test('a tool opened with internet still works when the connection drops', async ({ page, context, browserName }) => {
    if (!offlineTestable(browserName)) return;
    // watch() routes every request, and Playwright turns the browser's cache off for a page with routing. This
    // test is about that cache, so it records the same things by listening instead.
    const w = await listen(page);
    await page.goto('/merge-pdf');
    await ready(page);
    await warmedUp(page, 'merge-pdf');
    await context.setOffline(true);
    await page.locator('[data-file-input]').setInputFiles(twoPdfs);
    await page.getByRole('button', { name: 'Merge PDFs' }).click();
    await expect(page.locator('[data-metrics]')).toContainText('Pages2');
    const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /^Download/ }).first().click()]);
    const doc = await getDocument({ data: new Uint8Array(await readFile((await d.path())!)), verbosity: 0 }).promise;
    expect(doc.numPages).toBe(2);
    await context.setOffline(false);
    await expectClean(page, w);
  });

  test('when the code could not be fetched before the connection dropped, it says so plainly', async ({ page, context, browserName }) => {
    if (!offlineTestable(browserName)) return;
    const w = await watch(page);
    // As if the connection dropped before the background fetch: no list of code files arrives.
    await page.route('**/apps/merge-pdf.code.json', (r) => r.abort());
    await page.goto('/merge-pdf');
    await ready(page);
    await context.setOffline(true);
    await page.locator('[data-file-input]').setInputFiles(twoPdfs);
    await page.getByRole('button', { name: 'Merge PDFs' }).click();
    await expect(page.getByRole('alert')).toHaveText(
      'You are offline, and this tool is not saved on this device. Connect to the internet and try again. To use it without internet, install it as an app and open it once while online.',
    );
    await context.setOffline(false);
    // No request left the site; the only console errors are the aborted list and the tool's code failing to load.
    expect(w.external).toEqual([]);
    for (const e of w.consoleErrors) expect(e).toMatch(/net::ERR_|Failed to load|NetworkError|network connection|Load failed/i);
  });
});

test.describe('installed apps without internet', () => {
  test('Merge PDF merges real files offline, and the saved page keeps its security headers', async ({ page, context, browserName }) => {
    if (!offlineTestable(browserName)) return;
    const w = await watch(page);
    await page.goto('/merge-pdf');
    await ready(page);
    await install(page, 'merge-pdf');
    await expect(page.getByRole('status').filter({ hasText: 'Saved on this device' })).toHaveText('Saved on this device. Merge PDF now works without internet.');
    const res = await offline(context, page, '/merge-pdf');
    expect(res?.headers()['content-security-policy']).toContain("default-src 'none'");
    await ready(page);
    await page.locator('[data-file-input]').setInputFiles([
      { name: 'one.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makePdf('Offline one')) },
      { name: 'two.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makePdf('Offline two')) },
    ]);
    await page.getByRole('button', { name: 'Merge PDFs' }).click();
    await expect(page.locator('.stamp')).toHaveText('MERGED');
    const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /^Download/ }).first().click()]);
    const doc = await getDocument({ data: new Uint8Array(await readFile((await d.path())!)), verbosity: 0 }).promise;
    expect(doc.numPages).toBe(2);
    await expectClean(page, w);
  });

  test('Compress image runs its WebAssembly codecs offline', async ({ page, context, browserName }) => {
    if (!offlineTestable(browserName)) return;
    const w = await watch(page);
    await page.goto('/compress-image');
    await ready(page);
    await install(page, 'compress-image');
    await offline(context, page, '/compress-image');
    await ready(page);
    // An uncompressed PNG: the PNG optimiser (WebAssembly) must make it smaller.
    const png = Buffer.from(storedPng(photo(300, 200)));
    await page.locator('[data-file-input]').setInputFiles([{ name: 'photo.png', mimeType: 'image/png', buffer: png }]);
    await page.getByRole('button', { name: 'Compress images' }).click();
    const link = page.getByRole('link', { name: 'Download photo-compressed-by-desk.png' });
    await expect(link).toBeVisible({ timeout: 60_000 });
    const [d] = await Promise.all([page.waitForEvent('download'), link.click()]);
    const bytes = new Uint8Array(await readFile((await d.path())!));
    expect(sniff(bytes)).toBe('png');
    expect(bytes.byteLength).toBeLessThan(png.length);
    await expectClean(page, w);
  });

  test('PDF to text reads Hindi and ₹ offline', async ({ page, context, browserName }) => {
    if (!offlineTestable(browserName)) return;
    const w = await watch(page);
    await page.goto('/pdf-to-text');
    await ready(page);
    await install(page, 'pdf-to-text');
    await offline(context, page, '/pdf-to-text');
    await ready(page);
    await page
      .locator('[data-file-input]')
      .setInputFiles([{ name: 'वेतन.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdfWithText([['वेतन ₹1,00,000.50']])) }]);
    await page.getByRole('button', { name: 'Get text' }).click();
    await expect(page.locator('[data-text-output]')).toHaveValue(/वेतन ₹1,00,000\.50/, { timeout: 30_000 });
    await expectClean(page, w);
  });

  test('Word counter counts offline', async ({ page, context, browserName }) => {
    if (!offlineTestable(browserName)) return;
    const w = await watch(page);
    await page.goto('/word-counter');
    await ready(page);
    await install(page, 'word-counter');
    await offline(context, page, '/word-counter#from-somewhere');
    await ready(page);
    await page.getByLabel('Your text').fill('one two three');
    await expect(page.locator('[data-metrics] dd').first()).toHaveText('3');
    await expectClean(page, w);
  });

  test('the Desk app saves its home page, and a tool it never opened says it is not saved', async ({ page, context, browserName }) => {
    if (!offlineTestable(browserName)) return;
    const w = await watch(page);
    await page.goto('/');
    await install(page, 'desk');
    await offline(context, page, '/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('a[href="/merge-pdf"]').first()).toBeVisible();
    await offline(context, page, '/split-pdf');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('This page is not saved on this device');
    await expectClean(page, w);
  });

  test('saves only Desk files listed for the app, never a chosen file', async ({ page, context, browserName }) => {
    if (!offlineTestable(browserName)) return;
    const w = await watch(page);
    await page.goto('/merge-pdf');
    await ready(page);
    await install(page, 'merge-pdf');
    await offline(context, page, '/merge-pdf');
    await ready(page);
    await page.locator('[data-file-input]').setInputFiles([
      { name: 'secret-one.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makePdf('one')) },
      { name: 'secret-two.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makePdf('two')) },
    ]);
    await page.getByRole('button', { name: 'Merge PDFs' }).click();
    await expect(page.locator('.stamp')).toHaveText('MERGED');
    const p = plan();
    const stored = await page.evaluate(async () => {
      const out: string[] = [];
      for (const name of await caches.keys()) {
        for (const req of await (await caches.open(name)).keys()) out.push(`${name} ${new URL(req.url).pathname}`);
      }
      return out.sort();
    });
    const expected = [...new Set([...p.shared, ...p.apps['merge-pdf']!])].map((f) => `desk-${p.version} ${f}`);
    expect(stored).toEqual([...expected, 'desk-saved /__desk-saved'].sort());
    await expectClean(page, w);
  });
});

test('every tool opens offline once installed, with every file it needs', async ({ page, context }, info) => {
  // One browser is enough for this sweep: it checks the build's file lists, not the browser.
  if (info.project.name !== 'chromium') return;
  test.setTimeout(300_000);
  const w = await watch(page);
  const p = plan();
  const tools = Object.keys(p.apps).filter((a) => a !== 'desk');
  expect(tools.length).toBeGreaterThanOrEqual(50);
  await page.goto('/word-counter');
  await install(page, 'word-counter');
  for (const t of tools) {
    const saved = await page.evaluate(async (app) => {
      const reg = await navigator.serviceWorker.ready;
      return new Promise<boolean>((resolve) => {
        const ch = new MessageChannel();
        ch.port1.onmessage = (e: MessageEvent<{ ok?: boolean }>) => resolve(e.data?.ok === true);
        reg.active!.postMessage({ type: 'save', app }, [ch.port2]);
      });
    }, t);
    expect(saved, t).toBe(true);
  }
  await context.setOffline(true);
  for (const t of tools) {
    await page.goto(`/${t}`);
    await ready(page);
    // Every file on the tool's list comes from the device: scripts, workers, WebAssembly and fonts.
    const failed = await page.evaluate(async (files) => {
      const bad: string[] = [];
      for (const f of files) if (!(await fetch(f).catch(() => null))?.ok) bad.push(f);
      return bad;
    }, p.apps[t]!);
    expect(failed, t).toEqual([]);
  }
  await expectClean(page, w);
});

test.describe('Open with', () => {
  // The browser hands files opened from the computer's menus to window.launchQueue (Chrome and Edge on computers).
  // This stands in for it with the same shape: a consumer that gets file handles.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __launch: (files: { name: string; type: string; text: string }[]) => void };
      let consumer: ((p: { files: unknown[] }) => void) | null = null;
      // Chromium has its own launchQueue, which only the browser can fill: replace it.
      Object.defineProperty(window, 'launchQueue', {
        configurable: true,
        value: { setConsumer: (c: (p: { files: unknown[] }) => void) => (consumer = c) },
      });
      w.__launch = (files) =>
        consumer?.({
          files: files.map((f) => ({ kind: 'file', getFile: async () => new File([f.text], f.name, { type: f.type }) })),
        });
    });
  });

  test('PDFs opened with the Merge PDF app arrive in its file list, and merge', async ({ page }) => {
    const w = await watch(page);
    await page.goto('/merge-pdf');
    await ready(page);
    const one = new TextDecoder('latin1').decode(makePdf('Opened one'));
    const two = new TextDecoder('latin1').decode(makePdf('Opened two'));
    await page.evaluate(
      ([a, b]) => {
        // The PDFs are plain ASCII, so a string carries their bytes exactly.
        (window as unknown as { __launch: (f: { name: string; type: string; text: string }[]) => void }).__launch([
          { name: 'one.pdf', type: 'application/pdf', text: a! },
          { name: 'two.pdf', type: 'application/pdf', text: b! },
        ]);
      },
      [one, two],
    );
    await expect(page.locator('[data-file-list] .file-name')).toHaveText(['one.pdf', 'two.pdf']);
    await page.getByRole('button', { name: 'Merge PDFs' }).click();
    await expect(page.locator('[data-metrics]')).toContainText('Pages2');
    await expectClean(page, w);
  });

  test('a file the tool cannot open gets the usual plain error', async ({ page }) => {
    const w = await watch(page);
    await page.goto('/pdf-to-text');
    await ready(page);
    await page.evaluate(() =>
      (window as unknown as { __launch: (f: { name: string; type: string; text: string }[]) => void }).__launch([
        { name: 'notes.pdf', type: 'application/pdf', text: 'not really a PDF' },
      ]),
    );
    await expect(page.locator('[data-error]')).not.toBeEmpty();
    await expectClean(page, w);
  });
});
