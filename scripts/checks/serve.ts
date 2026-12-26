// Starts `wrangler dev` on dist/ (the real Workers Static Assets engine, with _headers) for page checks.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

export const PORT = 8789;
export const BASE = `http://127.0.0.1:${PORT}`;

export async function serve(): Promise<() => void> {
  const child = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--local'], {
    cwd: ROOT,
    stdio: 'ignore',
    detached: true,
  });
  const stop = () => {
    try {
      process.kill(-child.pid!, 'SIGTERM');
    } catch {
      /* already stopped */
    }
  };
  for (let i = 0; i < 120; i++) {
    try {
      const res = await fetch(`${BASE}/`);
      if (res.ok) return stop;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  stop();
  throw new Error('wrangler dev did not start within 60 seconds');
}

/**
 * Pages for the slow checks (Lighthouse, Impeccable). All tool pages share one frame, so a PR checks one page of
 * each kind. Release PRs (develop to main) set ALL_PAGES=1 and check every page.
 */
const SAMPLE = ['/', '/merge-pdf', '/crop-image', '/word-counter', '/exam-forms'];
export function checkedPaths(): string[] {
  const all = sitemapPaths();
  if (process.env.ALL_PAGES === '1') return all;
  const missing = SAMPLE.filter((p) => !all.includes(p));
  if (missing.length) throw new Error(`Sample pages not in the sitemap: ${missing.join(', ')}`);
  return SAMPLE;
}

/** Pages listed in the built sitemap, as paths. */
export function sitemapPaths(): string[] {
  const xml = readFileSync(join(ROOT, 'dist/sitemap.xml'), 'utf8');
  const paths = [...xml.matchAll(/<loc>https:\/\/desk\.kalpit\.me([^<]*)<\/loc>/g)].map((m) => m[1] || '/');
  // An empty list would make every page check pass without checking anything.
  if (paths.length < 3) throw new Error(`dist/sitemap.xml lists ${paths.length} page(s); expected at least home, privacy and licences`);
  return paths;
}
