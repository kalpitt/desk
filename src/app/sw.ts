// The service worker: it lets installed apps open without internet (docs/ARCHITECTURE.md, "Apps").
// Registered only by an installed app (src/app/app.ts), never for a visit in a browser tab.
// It saves Desk's own pages and code, never a user's file: it only ever stores the files listed in the plan below,
// fetched from this site with GET. Everything else goes to the network untouched.
// Built by scripts/apps.ts into /sw.js with DESK_PLAN filled in.
import type { OfflinePlan } from './plan.ts';

declare const DESK_PLAN: OfflinePlan;

interface ExtendableEvent extends Event {
  waitUntil(p: Promise<unknown>): void;
}
interface FetchEvent extends ExtendableEvent {
  readonly request: Request;
  respondWith(r: Response | Promise<Response>): void;
}
interface ExtendableMessageEvent extends ExtendableEvent {
  readonly data: unknown;
  readonly ports: readonly MessagePort[];
}
interface SwScope {
  addEventListener(type: 'install' | 'activate', fn: (e: ExtendableEvent) => void): void;
  addEventListener(type: 'fetch', fn: (e: FetchEvent) => void): void;
  addEventListener(type: 'message', fn: (e: ExtendableMessageEvent) => void): void;
  readonly clients: { claim(): Promise<void> };
  readonly location: Location;
}
const sw = self as unknown as SwScope;

const PLAN = DESK_PLAN;
/** One cache per build. A new build gets a new cache, filled before it takes over, so pages and code always match. */
const CACHE = `desk-${PLAN.version}`;
/** Which apps this device has saved, kept across builds. */
const SAVED_CACHE = 'desk-saved';
const SAVED_KEY = '/__desk-saved';
/** On a slow connection, a saved page is shown from the device after this long. */
const NETWORK_WAIT_MS = 4000;

async function savedApps(): Promise<string[]> {
  const res = await (await caches.open(SAVED_CACHE)).match(SAVED_KEY);
  if (!res) return [];
  const list: unknown = await res.json().catch(() => []);
  return Array.isArray(list) ? list.filter((a): a is string => typeof a === 'string' && a in PLAN.apps) : [];
}

/** Adds an app to the saved list. Resolves to whether it is new there (saved for the first time on this device). */
async function rememberApp(app: string): Promise<boolean> {
  const list = new Set(await savedApps());
  if (list.has(app)) return false;
  list.add(app);
  const body = JSON.stringify([...list].sort());
  await (await caches.open(SAVED_CACHE)).put(SAVED_KEY, new Response(body, { headers: { 'Content-Type': 'application/json' } }));
  return true;
}

/** Fetches and stores every file an app needs that this build's cache does not hold yet. */
async function fill(apps: readonly string[]): Promise<void> {
  const cache = await caches.open(CACHE);
  const want = new Set(PLAN.shared);
  for (const a of apps) for (const f of PLAN.apps[a] ?? []) want.add(f);
  const missing: string[] = [];
  for (const f of want) if (!(await cache.match(f))) missing.push(f);
  // addAll stores nothing unless every file arrived with a 2xx answer.
  if (missing.length > 0) await cache.addAll(missing);
}

sw.addEventListener('install', (e) => {
  // A new build saves what this device had saved before it takes over. If that fails (no internet), the old build
  // keeps serving, and the browser tries again later.
  e.waitUntil(savedApps().then(fill));
});

sw.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith('desk-') && name !== CACHE && name !== SAVED_CACHE) await caches.delete(name);
      await sw.clients.claim();
    })(),
  );
});

sw.addEventListener('message', (e) => {
  const data = e.data as { type?: unknown; app?: unknown } | null;
  const port = e.ports[0];
  if (!data || data.type !== 'save' || typeof data.app !== 'string' || !(data.app in PLAN.apps)) {
    port?.postMessage({ ok: false });
    return;
  }
  const app = data.app;
  e.waitUntil(
    (async () => {
      try {
        await fill([app]);
        const fresh = await rememberApp(app);
        port?.postMessage({ ok: true, fresh });
      } catch {
        port?.postMessage({ ok: false });
      }
    })(),
  );
});

/** Saved pages are stored under their path, without a query or #mark. */
const pageKey = (url: URL) => (url.pathname.length > 1 ? url.pathname.replace(/\/$/, '') : '/');

async function page(req: Request, url: URL): Promise<Response> {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(pageKey(url));
  const network = fetch(req);
  if (!saved) {
    try {
      return await network;
    } catch {
      return (await cache.match(PLAN.offlinePage)) ?? Response.error();
    }
  }
  network.catch(() => undefined);
  // The network answer wins while it is quick: it may be a newer build. Offline, or slow, the saved page is used.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Response>((resolve) => {
    timer = setTimeout(() => resolve(saved), NETWORK_WAIT_MS);
  });
  try {
    return await Promise.race([network, late]);
  } catch {
    return saved;
  } finally {
    clearTimeout(timer);
  }
}

sw.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== sw.location.origin || url.pathname === '/sw.js') return;
  if (req.mode === 'navigate') {
    e.respondWith(page(req, url));
    return;
  }
  // Code, styles and fonts: the build's names change whenever their content does, so a stored copy is always right.
  // Byte ranges (some browsers ask for part of a file) go to the network, since a stored answer is the whole file.
  if (req.headers.has('range')) return;
  e.respondWith(
    caches
      .open(CACHE)
      .then((c) => c.match(url.pathname, { ignoreVary: true }))
      .then((hit) => hit ?? fetch(req)),
  );
});
