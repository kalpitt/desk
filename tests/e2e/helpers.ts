import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

/** Every page in the test build: the sitemap plus pages that are not in it. */
export function allPages(): string[] {
  const sitemap = readFileSync('dist/sitemap.xml', 'utf8');
  const paths = [...sitemap.matchAll(/<loc>https:\/\/desk\.kalpit\.me([^<]*)<\/loc>/g)].map((m) => m[1] || '/');
  return [...new Set([...paths, '/test-echo', '/converters'])];
}

/** The only host a built page may contact besides itself (decision 16a). Blocked in tests, never loaded. */
export const ALLOWED_EXTERNAL_HOSTS = new Set<string>();

export interface Watch {
  external: string[];
  consoleErrors: string[];
  cspViolations: string[];
}

/**
 * Watch a page for requests to other hosts, console errors and CSP violations.
 * Requests to other hosts are aborted, so a test can never leak anything even when it fails.
 */
export async function watch(page: Page): Promise<Watch> {
  const w: Watch = { external: [], consoleErrors: [], cspViolations: [] };
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      (window as unknown as { __csp: string[] }).__csp ??= [];
      (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const local = url.hostname === '127.0.0.1' || url.protocol === 'blob:' || url.protocol === 'data:';
    if (local) return route.continue();
    w.external.push(url.href);
    return route.abort('blockedbyclient');
  });
  page.on('console', (m) => {
    if (m.type() === 'error') w.consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => w.consoleErrors.push(e.message));
  return w;
}

export async function cspViolations(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);
}

export async function expectClean(page: Page, w: Watch) {
  const disallowed = w.external.filter((u) => !ALLOWED_EXTERNAL_HOSTS.has(new URL(u).hostname));
  expect(disallowed, 'requests to other hosts').toEqual([]);
  expect(w.consoleErrors, 'console errors').toEqual([]);
  expect(await cspViolations(page), 'CSP violations').toEqual([]);
}

/**
 * Presses Start again once the pictures of the last file have finished loading: `previews` is how many chosen files
 * show a picture in the file list. Start again drops those pictures, and WebKit logs a picture whose loading is cut
 * short as the console error "Failed to load resource" (seen in Compress PDF and Split PDF; same cause as #117). That is
 * noise, not a fault of the page: the waiting changes nothing else, and expectClean still fails on any console error.
 */
export async function startAgain(page: Page, previews: number) {
  // A preview stopped for the job is drawn again after it, so it may not be in the list yet.
  await expect(page.locator('[data-file-list] .file-thumb img')).toHaveCount(previews, { timeout: 30_000 });
  await expect
    // blob: pictures only: they are the ones Start again drops. The install sheet's icon loads lazily, so it can wait.
    .poll(() => page.evaluate(() => [...document.images].every((img) => !img.src.startsWith('blob:') || img.complete)), {
      message: 'every blob: picture loaded',
      timeout: 30_000,
    })
    .toBe(true);
  await page.getByRole('button', { name: 'Start again' }).click();
}
