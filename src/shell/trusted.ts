// Trusted Types: the CSP allows exactly one policy, "desk". It is created when this module loads,
// and it only approves scripts from this site's own /assets/ folder, so ToolShell can start workers
// and nothing else can turn a string into a script URL. Browsers without Trusted Types get the checked URL.
interface TrustedTypesLike {
  createPolicy(name: string, rules: { createScriptURL(input: string): string }): { createScriptURL(input: string): unknown };
}

function checkedAssetUrl(input: string): string {
  const url = new URL(input, location.href);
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
