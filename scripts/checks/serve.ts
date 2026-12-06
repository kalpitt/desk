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

/** Pages listed in the built sitemap, as paths. */
export function sitemapPaths(): string[] {
  const xml = readFileSync(join(ROOT, 'dist/sitemap.xml'), 'utf8');
  return [...xml.matchAll(/<loc>https:\/\/desk\.kalpit\.me([^<]*)<\/loc>/g)].map((m) => m[1] || '/');
}
