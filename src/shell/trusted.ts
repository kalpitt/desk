// Trusted Types: the CSP allows exactly one policy, "desk", and it only lets ToolShell start
// workers from this site's own /assets/ folder. Browsers without Trusted Types get the plain URL.
interface TrustedTypePolicyLike {
  createScriptURL(input: string): unknown;
}
interface TrustedTypesLike {
  createPolicy(name: string, rules: { createScriptURL(input: string): string }): TrustedTypePolicyLike;
}

let policy: TrustedTypePolicyLike | null | undefined;

export function workerScriptUrl(url: string): string | URL {
  const checked = new URL(url, location.href);
  if (checked.origin !== location.origin || !checked.pathname.startsWith('/assets/') || !checked.pathname.endsWith('.js')) {
    throw new Error('Workers may only load from /assets/ on this site');
  }
  if (policy === undefined) {
    const tt = (globalThis as { trustedTypes?: TrustedTypesLike }).trustedTypes;
    policy = tt ? tt.createPolicy('desk', { createScriptURL: (input) => new URL(input, location.href).href }) : null;
  }
  // The Worker constructor accepts a TrustedScriptURL where Trusted Types exist.
  return policy ? (policy.createScriptURL(checked.href) as string) : checked;
}
