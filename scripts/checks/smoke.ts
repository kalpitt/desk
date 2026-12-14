// Live smoke test after each deploy (PLAN.md Phase 1): the new build is served, pages answer 200,
// the security headers are there, unknown paths get a real 404, assets load, and kalpit.me/desk sends
// visitors to desk.kalpit.me.
// Usage: node scripts/checks/smoke.ts https://desk.kalpit.me <commit>
import { finish } from './lib.ts';
import { pointsToDesk } from './redirect.ts';

const base = (process.argv[2] ?? '').replace(/\/$/, '');
const commit = process.argv[3] ?? '';
if (!/^https:\/\/|^http:\/\/127\.0\.0\.1:/.test(base)) throw new Error('usage: smoke.ts https://host <commit>');

const problems: string[] = [];
const get = (path: string) => fetch(`${base}${path}`, { redirect: 'manual', headers: { 'user-agent': 'desk-smoke-test' }, signal: AbortSignal.timeout(10_000) });

// 1. The new version is live. Cloudflare can take a little while to reach every location.
let home = '';
for (let attempt = 1; attempt <= 24; attempt++) {
  let status = 0;
  try {
    const res = await get(`/?smoke=${Date.now()}`);
    status = res.status;
    home = await res.text();
  } catch (e) {
    home = '';
    status = -1;
    console.log(`Not reachable yet: ${(e as Error).message}`);
  }
  if (status === 200 && (!commit || home.includes(`<meta name="desk-build" content="${commit}">`))) break;
  if (attempt === 24) {
    finish('Live smoke test', [`home page does not show build ${commit || '(any)'} after 2 minutes (status ${status})`]);
  }
  await new Promise((r) => setTimeout(r, 5000));
}

function checkHeaders(path: string, res: Response) {
  const csp = res.headers.get('content-security-policy') ?? '';
  if (!csp.includes("default-src 'none'") || !csp.includes("frame-ancestors 'none'") || /'unsafe-/.test(csp)) {
    problems.push(`${path}: CSP header missing or weaker than expected: "${csp}"`);
  }
  if (res.headers.get('x-content-type-options') !== 'nosniff') problems.push(`${path}: no X-Content-Type-Options: nosniff`);
  if (res.headers.get('referrer-policy') !== 'no-referrer') problems.push(`${path}: no Referrer-Policy: no-referrer`);
  if (!(res.headers.get('permissions-policy') ?? '').includes('camera=()')) problems.push(`${path}: Permissions-Policy missing`);
  if (!/max-age=\d{8,}/.test(res.headers.get('strict-transport-security') ?? '')) problems.push(`${path}: HSTS missing`);
}

// 2. Pages answer 200 with the security headers.
for (const path of ['/', '/privacy', '/licenses', '/sitemap.xml', '/robots.txt']) {
  const res = await get(path);
  if (res.status !== 200) problems.push(`${path}: status ${res.status}, expected 200`);
  checkHeaders(path, res);
  await res.arrayBuffer();
}

// 3. A real 404 for a missing page, with the desk 404 page.
{
  const res = await get(`/no-such-page-${Date.now()}`);
  const text = await res.text();
  if (res.status !== 404) {
    // Enough to trace the answer in Cloudflare: which data centre and cache answered, and what it said.
    const trace = `cf-ray ${res.headers.get('cf-ray') ?? '-'}, cache ${res.headers.get('cf-cache-status') ?? '-'}`;
    problems.push(`missing page: status ${res.status}, expected 404 (${trace}; body starts: ${JSON.stringify(text.slice(0, 200))})`);
  }
  checkHeaders('missing page', res);
  if (!text.includes('This page is not on the desk')) problems.push('missing page: the desk 404 page was not served');
}

// 4. The stylesheet, scripts and fonts the home page uses all load.
const assets = [...home.matchAll(/(?:href|src)="(\/(?:assets|fonts)\/[^"]+)"/g)].map((m) => m[1]!);
if (assets.length === 0) problems.push('home page references no assets');
for (const a of new Set(assets)) {
  const res = await get(a);
  if (res.status !== 200) problems.push(`${a}: status ${res.status}`);
  await res.arrayBuffer();
}

// 5. The domain is attached to this Worker: the page is ours, over HTTPS, on the canonical host.
if (!home.includes('<link rel="canonical" href="https://desk.kalpit.me/">')) problems.push('home page is not the Desk home page');

// 6. The old address kalpit.me/desk sends people here (live site only; the redirect lives on kalpit.me).
// Accepts an HTTPS redirect, or a redirect page with a meta refresh to desk.kalpit.me.
if (base === 'https://desk.kalpit.me') problems.push(...(await checkOldAddress()));

async function checkOldAddress(): Promise<string[]> {
  let url = 'https://kalpit.me/desk';
  for (let hop = 0; hop < 4; hop++) {
    let res: Response;
    try {
      res = await fetch(url, { redirect: 'manual', headers: { 'user-agent': 'desk-smoke-test' }, signal: AbortSignal.timeout(10_000) });
    } catch (e) {
      return [`kalpit.me/desk: not reachable (${(e as Error).message})`];
    }
    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      let next: URL;
      try {
        next = new URL(location, url);
      } catch {
        return [`kalpit.me/desk: invalid redirect target (${location.slice(0, 200)})`];
      }
      await res.arrayBuffer();
      if (next.origin === 'https://desk.kalpit.me') return [];
      if (next.protocol !== 'https:') return [`kalpit.me/desk: redirects over plain http (${next.origin})`];
      if (next.hostname !== 'kalpit.me' && next.hostname !== 'www.kalpit.me') return [`kalpit.me/desk: redirects to ${next.origin}, not https://desk.kalpit.me`];
      url = next.href; // e.g. /desk -> /desk/ on kalpit.me itself
      continue;
    }
    if (res.status === 200 && pointsToDesk(await res.text())) return [];
    return [`kalpit.me/desk: status ${res.status}, and it does not send visitors to https://desk.kalpit.me`];
  }
  return ['kalpit.me/desk: too many redirects on kalpit.me before reaching desk.kalpit.me'];
}

console.log(`Checked ${base} (build ${commit || 'any'}).`);
finish('Live smoke test', problems);
