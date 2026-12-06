// Files whose changes need Kalpit's OK (AGENTS.md "Reviews"). Kept to what really needs him (decided
// 2026-12-06): anything that could weaken the checks that judge a PR, the rules, deploy and secrets,
// the security headers, and the privacy promise. Everything else merges into develop on checks + reviews.
export const PROTECTED: readonly RegExp[] = [
  // Checks, reviews, deploy and secrets: CI workflows and the code they run.
  /^\.github\/(workflows|actions)\//,
  /^scripts\/(checks|review)\//,
  /^scripts\/audit\.sh$/,
  /^scripts\/install-vale\.sh$/,
  /^\.vale\.ini$/,
  /^\.vale\/styles\/(?!config\/vocabularies\/)/,
  /^playwright\.config\.ts$/,
  /^vitest\.config\.ts$/,
  /^docs\/reviews\/(findings-schema\.json|AUDIT-PROMPT\.md)$/,
  /^\.claude\//,
  // The rules.
  /^AGENTS\.md$/,
  // Security headers, hosting and the Trusted Types policy.
  /(^|\/)_headers$/,
  /^wrangler\.jsonc$/,
  /^src\/shell\/trusted\.ts$/,
  // The privacy promise and the privacy page.
  /^src\/site\/(copy|pages)\.ts$/,
];

// package.json is protected only when something other than the dependency lists changes: its "scripts"
// are what CI runs (npm test, npm run build), so changing them could weaken a check. Adding or bumping a
// package is judged by the licence check, npm audit and OSV-Scanner instead.
const DEP_FIELDS = new Set(['dependencies', 'devDependencies']);

export function packageJsonNeedsOk(base: string | null, head: string | null): boolean {
  if (base === null || head === null) return true;
  try {
    const strip = (s: string) => {
      const o = JSON.parse(s) as Record<string, unknown>;
      return JSON.stringify(Object.keys(o).filter((k) => !DEP_FIELDS.has(k)).sort().map((k) => [k, o[k]]));
    };
    return strip(base) !== strip(head);
  } catch {
    return true;
  }
}

export function protectedFiles(paths: readonly string[], packageJson?: { base: string | null; head: string | null }): string[] {
  return paths.filter((p) => {
    if (p === 'package.json') return packageJson ? packageJsonNeedsOk(packageJson.base, packageJson.head) : true;
    return PROTECTED.some((re) => re.test(p));
  });
}
