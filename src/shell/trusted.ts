// Trusted Types: the CSP allows exactly one policy, "desk". It is created when this module loads,
// and it only approves scripts from this site's own /assets/ folder, so ToolShell can start workers,
// plus the one service worker, /sw.js, which installed apps start (src/app/app.ts).
// Nothing else can turn a string into a script URL. Browsers without Trusted Types get the checked URL.
interface TrustedTypesLike {
  createPolicy(name: string, rules: { createScriptURL(input: string): string }): { createScriptURL(input: string): unknown };
}

/** The service worker's address. It sits at the top of the site, so it can serve every page of every app. */
const SERVICE_WORKER = '/sw.js';

function checkedAssetUrl(input: string): string {
  const url = new URL(input, location.href);
  if (url.origin === location.origin && url.pathname === SERVICE_WORKER && url.search === '' && url.hash === '') return url.href;
  if (url.origin !== location.origin || !url.pathname.startsWith('/assets/') || !url.pathname.endsWith('.js')) {
    throw new TypeError('Only scripts from /assets/ on this site may run');
  }
  return url.href;
}

const tt = (globalThis as { trustedTypes?: TrustedTypesLike }).trustedTypes;
const policy = tt ? tt.createPolicy('desk', { createScriptURL: checkedAssetUrl }) : null;

/** A URL the Worker constructor accepts under the site's CSP. Throws for anything outside /assets/. */
export function workerScriptUrl(url: string): string {
  // The Worker constructor accepts a TrustedScriptURL where Trusted Types exist.
  return policy ? (policy.createScriptURL(url) as string) : checkedAssetUrl(url);
}

/** The service worker's URL, for navigator.serviceWorker.register under the site's CSP. */
export function serviceWorkerUrl(): string {
  return workerScriptUrl(SERVICE_WORKER);
}
