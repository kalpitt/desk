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
});
