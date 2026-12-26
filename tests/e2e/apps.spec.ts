import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { makePdf } from '../fixtures/hostile.ts';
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
  await saved(page, app);
}

/** Waits until the service worker controls the page and has saved this app on the device. */
async function saved(page: Page, app: string) {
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
