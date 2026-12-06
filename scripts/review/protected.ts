// Files whose changes need Kalpit's OK (AGENTS.md "Reviews"): CI, hosting, headers, packages, the rules,
// and the checks and review code themselves, so a PR cannot weaken the checks that judge it.
export const PROTECTED: readonly RegExp[] = [
  /^\.github\//,
  /(^|\/)_headers$/,
  /^wrangler\.jsonc$/,
  /^package(-lock)?\.json$/,
  /^AGENTS\.md$/,
  /^scripts\/(checks|review)\//,
  /^scripts\/audit\.sh$/,
  /^scripts\/install-vale\.sh$/,
  /^\.vale(\.ini|\/)/,
  /^playwright\.config\.ts$/,
  /^vitest\.config\.ts$/,
  /^docs\/reviews\/(findings-schema\.json|AUDIT-PROMPT\.md)$/,
  /^\.claude\//,
];

export function protectedFiles(paths: readonly string[]): string[] {
  return paths.filter((p) => PROTECTED.some((re) => re.test(p)));
}
