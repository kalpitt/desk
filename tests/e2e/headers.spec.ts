import { expect, test } from '@playwright/test';

// The security header baseline (PLAN.md Phase 1, decision N4). These check properties, not exact strings,
// so a weaker policy fails even if someone updates a copy of the header text.
function directives(csp: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const part of csp.split(';')) {
    const [name, ...values] = part.trim().split(/\s+/);
    if (name) map.set(name.toLowerCase(), values);
  }
  return map;
}

const PATHS = ['/', '/test-echo', '/privacy', '/licenses', '/no-such-page', '/favicon.svg', '/fonts/ibm-plex-sans-latin-400-normal.woff2'];

for (const path of PATHS) {
  test(`${path} sends the full security header baseline`, async ({ request }) => {
    const res = await request.get(path);
    const h = res.headers();
    const csp = h['content-security-policy'];
    expect(csp, 'CSP header').toBeTruthy();
    const d = directives(csp!);

    expect(d.get('default-src')).toEqual(["'none'"]);
    expect(d.get('frame-ancestors')).toEqual(["'none'"]);
    expect(d.get('base-uri')).toEqual(["'none'"]);
    expect(d.get('form-action')).toEqual(["'none'"]);
    expect(d.get('style-src')).toEqual(["'self'"]);
    expect(d.get('font-src')).toEqual(["'self'"]);
    expect(d.get('worker-src')).toEqual(["'self'"]);
    expect(d.get('require-trusted-types-for')).toEqual(["'script'"]);
    expect(d.get('trusted-types')).toEqual(['desk']);
    // Scripts: this site, plus exactly one outside script, Cloudflare's cookie-free visit counter (Kalpit, 15 Dec).
    // It reports to this site's own /cdn-cgi/rum, so connections stay this site only.
    // 'wasm-unsafe-eval' compiles WebAssembly from this site only; 'unsafe-eval' (eval, new Function) stays out.
    expect(d.get('script-src')).toEqual(["'self'", "'wasm-unsafe-eval'", 'https://static.cloudflareinsights.com']);
    expect(d.get('connect-src')).toEqual(["'self'"]);
    for (const [name, values] of d) {
      for (const v of values) {
        expect(v, `${name} must not allow ${v}`).not.toMatch(/^'unsafe-|^\*$|^https?:$|^'strict-dynamic'$/);
      }
    }

    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['referrer-policy']).toBe('no-referrer');
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['cross-origin-opener-policy']).toBe('same-origin');
    expect(h['strict-transport-security']).toMatch(/max-age=\d{8,}/);
    const pp = h['permissions-policy'] ?? '';
    for (const feature of ['camera', 'microphone', 'geolocation', 'payment', 'usb']) {
      expect(pp, feature).toContain(`${feature}=()`);
    }
  });
}

test('only the QR code scanner may ask for the camera, and nothing else changes there', async ({ request }) => {
  const site = (await request.get('/')).headers()['permissions-policy'] ?? '';
  const scanner = (await request.get('/qr-code-scanner')).headers()['permissions-policy'] ?? '';
  expect(scanner.split(',').length, 'one Permissions-Policy value, not two joined').toBe(site.split(',').length);
  expect(scanner).toBe(site.replace('camera=()', 'camera=(self)'));
  for (const feature of ['microphone', 'geolocation', 'payment', 'usb', 'display-capture']) expect(scanner).toContain(`${feature}=()`);
});

test('hashed assets are cached for a year, pages are revalidated', async ({ request, page }) => {
  await page.goto('/');
  const css = await page.locator('link[rel="stylesheet"]').getAttribute('href');
  expect(css).toMatch(/^\/assets\/site-[A-Z0-9]+\.css$/);
  const asset = await request.get(css!);
  expect(asset.headers()['cache-control']).toContain('immutable');
  const html = await request.get('/');
  expect(html.headers()['cache-control'] ?? '').not.toContain('immutable');
});

test('licence texts are kept out of search, pages are not', async ({ request }) => {
  // Plain-text licence files can't carry a canonical tag, so the server marks them noindex instead.
  const text = await request.get('/licenses/desk.txt');
  expect(text.status()).toBe(200);
  expect(text.headers()['x-robots-tag'] ?? '').toContain('noindex');
  for (const path of ['/', '/licenses', '/privacy']) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    expect(res.headers()['x-robots-tag'] ?? '', path).not.toContain('noindex');
  }
});
