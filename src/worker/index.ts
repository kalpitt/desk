// The Worker in front of Desk's files. It answers one address, /api/installed, and nothing else: every other request
// goes straight to the built files (wrangler.jsonc, assets.run_worker_first), so public/_headers still covers them.
//
// /api/installed counts app installs: one row per day and app name, with a number that goes up. The browser sends
// only the app's name (a tool's address, such as "merge-pdf", or "desk"), never a file, file name or anything about
// the person. Nothing else is stored: no IP address, no device, no time finer than the day.

/** The parts of Cloudflare's D1 database binding this Worker uses. */
export interface D1Like {
  prepare(sql: string): { bind(...values: unknown[]): D1StatementLike };
  batch(statements: D1StatementLike[]): Promise<unknown>;
}
export type D1StatementLike = object;

/** Cloudflare's binding to the built files (assets.binding in wrangler.jsonc). */
export interface AssetsLike {
  fetch(request: Request): Promise<Response>;
}

export interface Env {
  ASSETS: AssetsLike;
  /** Absent on the preview Worker, which counts nothing. */
  STATS?: D1Like;
}

/** App names are tool addresses: lowercase letters, digits and dashes. */
const APP_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_BODY = 64;

const CREATE = 'CREATE TABLE IF NOT EXISTS installs (day TEXT NOT NULL, app TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, app)) WITHOUT ROWID';
const ADD = 'INSERT INTO installs (day, app, count) VALUES (?1, ?2, 1) ON CONFLICT (day, app) DO UPDATE SET count = count + 1';

function answer(status: number, extra: Record<string, string> = {}): Response {
  return new Response(null, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', ...extra },
  });
}

/** Reads the app name from the request body, or null when the body is not one plausible name. */
async function appName(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > MAX_BODY) return null;
  const text = (await request.text()).trim();
  if (text.length === 0 || text.length > MAX_BODY || !APP_NAME.test(text)) return null;
  return text;
}

export async function handle(request: Request, env: Env, today = new Date()): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname !== '/api/installed') return answer(404);
  if (request.method !== 'POST') return answer(405, { Allow: 'POST' });
  // Only Desk's own pages send this. Browsers always set Sec-Fetch-Site; other sites' pages get "cross-site".
  const site = request.headers.get('sec-fetch-site');
  if (site !== null && site !== 'same-origin') return answer(403);

  const app = await appName(request);
  if (!app) return answer(400);
  // Count only apps that exist: each one has a manifest among the built files.
  const manifest = await env.ASSETS.fetch(new Request(new URL(`/apps/${app}.webmanifest`, url.origin)));
  if (!manifest.ok) return answer(400);
  if (!env.STATS) return answer(204);

  const day = today.toISOString().slice(0, 10);
  try {
    await env.STATS.batch([env.STATS.prepare(CREATE).bind(), env.STATS.prepare(ADD).bind(day, app)]);
  } catch {
    // Over the free plan's daily limit, or the database is unavailable: the count is lost, nothing else breaks.
    return answer(503);
  }
  return answer(204);
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, env);
  },
};
