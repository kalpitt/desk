// Protected files (AGENTS.md "Reviews"): anything that could weaken the checks that judge a PR, the rules,
// deploy and secrets, the security headers, and the privacy promise. A PR that changes one gets a second,
// separate AI review, the required check "Protected files review" (docs/reviews/GUARD-PROMPT.md), before
// the agent may merge it into develop. Decided 2026-12-06: Kalpit is not in the loop per PR.
export const PROTECTED: readonly RegExp[] = [
  // Checks, reviews, deploy and secrets: CI workflows and the code they run.
  /^\.github\/(workflows|actions)\//,
  /^scripts\/(checks|review)\//,
  /^scripts\/audit\.sh$/,
  /^scripts\/install-vale\.sh$/,
  /^\.vale(\.ini|\/)/, // vocabulary lines are regexes, so one line could switch spelling off
  /^scripts\/audit-render\.jq$/,
  /^scripts\/(build|tools)\.ts$/, // CI and deploy run the build: it copies _headers and writes the sitemap the checks use
  /^tsconfig\.json$/,
  /^playwright\.config\.ts$/,
  /^vitest\.config\.ts$/,
  /^docs\/reviews\/(findings-schema\.json|AUDIT-PROMPT\.md|GUARD-PROMPT\.md)$/,
  /^scripts\/merge-into-develop\.sh$/,
  /^\.claude\//,
  /(^|\/)\.gitattributes$/, // could make git show a change as "binary", hiding it from the reviews
  // Tests that guard the headers, the privacy copy, the gate and the checks.
  /^tests\/e2e\/headers\.spec\.ts$/,
  /^tests\/unit\/(copy|review|checks|no-ignores)\.test\.ts$/,
  /^tests\/fixtures\//,
  // The rules.
  /^AGENTS\.md$/,
  // Security headers, hosting and the Trusted Types policy.
  /(^|\/)_headers$/,
  /^wrangler\.(json|jsonc|toml)$/,
  /^src\/shell\/trusted\.ts$/,
  // The privacy promise and the privacy page.
  /^src\/site\/(copy|pages|tool-page|layout)\.ts$/,
];

// package.json is protected only when something other than the dependency lists changes: its "scripts"
// are what CI runs (npm test, npm run build), so changing them could weaken a check. A dependency change
// passes only when every new or changed version is a plain exact version from the npm registry, so a PR
// cannot swap a check tool (vitest, tsc, lighthouse...) for a stub through "npm:", "file:", git or a URL.
// The licence check, npm audit and OSV-Scanner then judge the package itself.
const DEP_FIELDS = ['dependencies', 'devDependencies'] as const;
const EXACT = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

export function packageJsonNeedsOk(base: string | null, head: string | null): boolean {
  if (base === null || head === null) return true;
  try {
    const b = JSON.parse(base) as Record<string, unknown>;
    const h = JSON.parse(head) as Record<string, unknown>;
    const rest = (o: Record<string, unknown>) =>
      JSON.stringify(Object.keys(o).filter((k) => !(DEP_FIELDS as readonly string[]).includes(k)).sort().map((k) => [k, o[k]]));
    if (rest(b) !== rest(h)) return true;
    for (const field of DEP_FIELDS) {
      const before = (b[field] ?? {}) as Record<string, unknown>;
      const after = (h[field] ?? {}) as Record<string, unknown>;
      for (const [name, version] of Object.entries(after)) {
        if (before[name] === version) continue;
        if (typeof version !== 'string' || !EXACT.test(version)) return true;
      }
    }
    return false;
  } catch {
    return true;
  }
}

// package-lock.json passes only when every package comes from the npm registry under its own name with an
// sha512 integrity hash, so a lockfile edit cannot point a check tool at another tarball. npm ci already
// refuses a lockfile that does not match package.json.
export function lockfileNeedsOk(head: string | null): boolean {
  if (head === null) return true;
  try {
    const lock = JSON.parse(head) as { packages?: Record<string, Record<string, unknown>> };
    if (!lock.packages) return true;
    for (const [key, entry] of Object.entries(lock.packages)) {
      if (key === '') continue;
      if (entry.inBundle === true) continue;
      const at = key.lastIndexOf('node_modules/');
      if (at === -1) return true;
      const name = key.slice(at + 'node_modules/'.length);
      if (entry.link !== undefined || (entry.name !== undefined && entry.name !== name)) return true;
      const file = `${name.split('/').at(-1)}-${String(entry.version)}.tgz`;
      if (entry.resolved !== `https://registry.npmjs.org/${name}/-/${file}`) return true;
      if (typeof entry.integrity !== 'string' || !entry.integrity.startsWith('sha512-')) return true;
    }
    return false;
  } catch {
    return true;
  }
}

export interface PackageFiles {
  base: string | null;
  head: string | null;
  lockHead: string | null;
}

export function protectedFiles(paths: readonly string[], pkg?: PackageFiles): string[] {
  return paths.filter((p) => {
    if (p === 'package.json') return pkg ? packageJsonNeedsOk(pkg.base, pkg.head) : true;
    if (p === 'package-lock.json') return pkg ? lockfileNeedsOk(pkg.lockHead) : true;
    return PROTECTED.some((re) => re.test(p));
  });
}
