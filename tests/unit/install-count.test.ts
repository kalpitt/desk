import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { handle, type D1Like, type D1StatementLike, type Env } from '../../src/worker/index.ts';

// The install counter (src/worker/index.ts) against a real SQLite database, the engine D1 runs on.

interface Statement extends D1StatementLike {
  sql: string;
  values: unknown[];
}

function database() {
  const db = new DatabaseSync(':memory:');
  const d1: D1Like = {
    prepare: (sql) => ({ bind: (...values) => ({ sql, values }) as Statement }),
    batch: async (statements) => {
      for (const s of statements as Statement[]) db.prepare(s.sql).run(...(s.values as string[]));
      return [];
    },
  };
  const rows = () => db.prepare('SELECT day, app, count FROM installs ORDER BY day, app').all();
  return { d1, rows };
}

const APPS = new Set(['merge-pdf', 'compress-image', 'desk']);
const assets = {
  fetch: async (r: Request) => new Response(null, { status: APPS.has(new URL(r.url).pathname.replace(/^\/apps\/|\.webmanifest$/g, '')) ? 200 : 404 }),
};

function post(body: string, headers: Record<string, string> = { 'sec-fetch-site': 'same-origin' }, path = '/api/installed') {
  return new Request(`https://desk.kalpit.me${path}`, { method: 'POST', body, headers });
}

const DAY = new Date('2026-12-15T10:00:00Z');

describe('install counter', () => {
  it('adds one per install, per day and app, and stores nothing else', async () => {
    const { d1, rows } = database();
    const env: Env = { ASSETS: assets, STATS: d1 };
    expect((await handle(post('merge-pdf'), env, DAY)).status).toBe(204);
    expect((await handle(post('merge-pdf'), env, DAY)).status).toBe(204);
    expect((await handle(post('desk'), env, DAY)).status).toBe(204);
    expect((await handle(post('merge-pdf'), env, new Date('2026-12-16T00:00:01Z'))).status).toBe(204);
    expect(rows()).toEqual([
      { day: '2026-12-15', app: 'desk', count: 1 },
      { day: '2026-12-15', app: 'merge-pdf', count: 2 },
      { day: '2026-12-16', app: 'merge-pdf', count: 1 },
    ]);
  });

  it('refuses names that are not Desk apps, and anything that looks like a file or text', async () => {
    const { d1, rows } = database();
    const env: Env = { ASSETS: assets, STATS: d1 };
    for (const body of ['', 'no-such-tool', 'Merge PDF', '../secrets', 'payslip.pdf', 'merge-pdf\nx', '₹', 'a'.repeat(65)]) {
      expect((await handle(post(body), env, DAY)).status, body).toBe(400);
    }
    expect(() => rows()).toThrow(/no such table/);
  });

  it('answers only a same-site POST to /api/installed', async () => {
    const { d1 } = database();
    const env: Env = { ASSETS: assets, STATS: d1 };
    expect((await handle(new Request('https://desk.kalpit.me/api/installed'), env)).status).toBe(405);
    expect((await handle(post('merge-pdf', { 'sec-fetch-site': 'cross-site' }), env)).status).toBe(403);
    expect((await handle(post('merge-pdf', {}, '/api/other'), env)).status).toBe(404);
    // Browsers always send Sec-Fetch-Site; a request without it (not from a browser page) is still only a name.
    expect((await handle(post('merge-pdf', {}), env)).status).toBe(204);
  });

  it('counts nothing where there is no database (the preview site), and a database failure only loses the count', async () => {
    expect((await handle(post('merge-pdf'), { ASSETS: assets }, DAY)).status).toBe(204);
    const broken: D1Like = { prepare: () => ({ bind: () => ({}) }), batch: () => Promise.reject(new Error('limit')) };
    expect((await handle(post('merge-pdf'), { ASSETS: assets, STATS: broken }, DAY)).status).toBe(503);
  });
});
