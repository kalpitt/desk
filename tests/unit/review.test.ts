import { describe, expect, it } from 'vitest';
import { numberDiff, parseDiff, verifyFinding } from '../../scripts/review/diff.ts';
import { parseReview } from '../../scripts/review/findings.ts';
import { applyResolutions, describeApiError, judge, lockfileSummary, parseResolutions, reviewRules, uncitablePaths } from '../../scripts/review/hydrogen.ts';
import { mdCell } from '../../scripts/review/github.ts';
import { lockfileNeedsOk, packageJsonNeedsOk, protectedFiles } from '../../scripts/review/protected.ts';

const DIFF = `diff --git a/src/a.ts b/src/a.ts
index 1..2 100644
--- a/src/a.ts
+++ b/src/a.ts
@@ -1,3 +1,4 @@
 const keep = 1;
-const old = 2;
+const added = fetch('https://evil.example');
+const second = 3;
 const tail = 4;
@@ -20,2 +21,3 @@ function f() {
   return 1;
+  // new comment at 22
 }
diff --git a/gone.ts b/gone.ts
deleted file mode 100644
--- a/gone.ts
+++ /dev/null
@@ -1 +0,0 @@
-x
`;

describe('parseDiff', () => {
  const files = parseDiff(DIFF);
  it('maps added lines to new-side line numbers', () => {
    expect([...files.keys()]).toEqual(['src/a.ts', 'gone.ts']);
    expect(files.get('gone.ts')?.deleted).toBe(true);
    const a = files.get('src/a.ts')!;
    expect(a.added.get(2)).toBe("const added = fetch('https://evil.example');");
    expect(a.added.get(3)).toBe('const second = 3;');
    expect(a.added.get(22)).toBe('  // new comment at 22');
    expect(a.added.has(1)).toBe(false);
  });

  it('verifies findings only on real added lines with matching evidence', () => {
    const ok = { file: 'src/a.ts', line: 2, evidence: "fetch('https://evil.example')" };
    expect(verifyFinding(files, ok)).toBe(true);
    expect(verifyFinding(files, { ...ok, line: 1 })).toBe(false); // unchanged line
    expect(verifyFinding(files, { ...ok, line: 99 })).toBe(false); // no such line
    expect(verifyFinding(files, { ...ok, file: 'src/b.ts' })).toBe(false); // not in diff
    expect(verifyFinding(files, { ...ok, evidence: 'made up code' })).toBe(false);
    expect(verifyFinding(files, { ...ok, evidence: '' })).toBe(false);
  });

  it('records removed lines by old-side number, and the protected files review may cite them', () => {
    const a = files.get('src/a.ts')!;
    expect(a.removed.get(2)).toBe('const old = 2;');
    expect(files.get('gone.ts')?.removed.get(1)).toBe('x');
    const removed = { file: 'src/a.ts', line: 2, evidence: 'const old = 2;' };
    expect(verifyFinding(files, removed)).toBe(false); // the normal review cites added lines only
    expect(verifyFinding(files, removed, { allowRemoved: true })).toBe(true);
    expect(verifyFinding(files, { ...removed, line: 1 }, { allowRemoved: true })).toBe(false); // unchanged line
    expect(verifyFinding(files, { ...removed, evidence: 'made up' }, { allowRemoved: true })).toBe(false);
  });
});

describe('review results', () => {
  const files = parseDiff(DIFF);
  const finding = (severity: string, line: number, evidence: string) => ({ severity, category: 'privacy-egress', file: 'src/a.ts', line, evidence, problem: 'p', fix: 'f' });

  it('rejects answers that do not match the schema', () => {
    expect(parseReview({ verdict: 'maybe', summary: '', findings: [] })).toBeNull();
    expect(parseReview({ verdict: 'pass', summary: 's', findings: [{ ...finding('P9', 2, 'x') }] })).toBeNull();
    expect(parseReview({ verdict: 'pass', summary: 's', findings: [{ ...finding('P1', 0, 'x') }] })).toBeNull();
    expect(parseReview('nonsense')).toBeNull();
  });

  it('blocks only on verified P0/P1, whatever the verdict says', () => {
    const review = parseReview({
      verdict: 'pass',
      summary: 's',
      findings: [finding('P0', 2, "fetch('https://evil.example')"), finding('P1', 1, 'const keep = 1;'), finding('P2', 3, 'const second = 3;')],
    })!;
    const j = judge(review, files);
    expect(j.blocking.map((f) => f.line)).toEqual([2]);
    expect(j.unverified.map((f) => f.line)).toEqual([1]);

    const onlyMadeUp = parseReview({ verdict: 'block', summary: 's', findings: [finding('P0', 50, 'nothing')] })!;
    expect(judge(onlyMadeUp, files).blocking).toEqual([]);
  });

  it('lets the protected files review block on a removed check line', () => {
    const review = parseReview({ verdict: 'block', summary: 's', findings: [finding('P1', 2, 'const old = 2;')] })!;
    expect(judge(review, files).blocking).toEqual([]);
    expect(judge(review, files, 'guard').blocking.map((f) => f.line)).toEqual([2]);
  });

  it('keeps model text from breaking tables or pinging people', () => {
    expect(mdCell('a | b\n@kalpitt <img src=x>')).toBe('a \\| b @​kalpitt &lt;img src=x>');
  });
});

describe('protected files', () => {
  it('flags CI, hosting, headers, rules, privacy copy and the checks themselves', () => {
    const flagged = [
      '.github/workflows/ci.yml', 'public/_headers', 'wrangler.jsonc', 'package.json', 'AGENTS.md', 'src/shell/trusted.ts',
      'src/site/copy.ts', 'src/site/pages.ts', 'scripts/checks/voice.ts', 'scripts/review/hydrogen.ts', '.vale.ini',
      '.vale/styles/Desk/Rule.yml', '.vale/styles/config/vocabularies/Desk/accept.txt', 'playwright.config.ts',
      'docs/reviews/findings-schema.json', 'docs/reviews/GUARD-PROMPT.md', 'scripts/merge-into-develop.sh', '.claude/settings.json', '.gitattributes', 'src/.gitattributes', 'scripts/build.ts', 'scripts/tools.ts', 'tsconfig.json',
      'scripts/audit-render.jq', 'wrangler.toml', 'wrangler.json', 'src/site/tool-page.ts', 'src/site/layout.ts',
      'tests/e2e/headers.spec.ts', 'tests/unit/copy.test.ts', 'tests/unit/review.test.ts', 'tests/fixtures/hostile.ts',
      'package-lock.json',
    ];
    expect(protectedFiles(flagged)).toEqual(flagged);
  });

  it('lets tool code, tool tests, docs and PR templates through', () => {
    expect(
      protectedFiles([
        'src/tools/merge-pdf/worker.ts', 'src/tools/merge-pdf/tool.ts', 'tests/e2e/shell.spec.ts', 'tests/unit/sniff.test.ts',
        'docs/PLAN.md', '.github/PULL_REQUEST_TEMPLATE/checkpoint.md',
      ]),
    ).toEqual([]);
  });

  it('lets a lockfile through only when every package comes from the npm registry under its own name', () => {
    const lock = (entry: Record<string, unknown>) =>
      JSON.stringify({ lockfileVersion: 3, packages: { '': { name: 'desk' }, 'node_modules/@scope/pkg': entry } });
    const good = { version: '1.2.3', resolved: 'https://registry.npmjs.org/@scope/pkg/-/pkg-1.2.3.tgz', integrity: 'sha512-abc' };
    expect(lockfileNeedsOk(lock(good))).toBe(false);
    expect(lockfileNeedsOk(lock({ ...good, resolved: 'https://evil.example/pkg-1.2.3.tgz' }))).toBe(true);
    expect(lockfileNeedsOk(lock({ ...good, resolved: 'https://registry.npmjs.org/stub/-/stub-1.2.3.tgz' }))).toBe(true);
    expect(lockfileNeedsOk(lock({ ...good, integrity: 'sha1-abc' }))).toBe(true);
    expect(lockfileNeedsOk(lock({ ...good, name: 'stub' }))).toBe(true);
    expect(lockfileNeedsOk(lock({ link: true, resolved: '../stub' }))).toBe(true);
    expect(lockfileNeedsOk(null)).toBe(true);
    expect(lockfileNeedsOk('{not json')).toBe(true);
    expect(protectedFiles(['package-lock.json'], { base: null, head: null, lockHead: lock(good) })).toEqual([]);
  });

  it('flags package.json only when more than the dependency lists change', () => {
    const base = JSON.stringify({ name: 'desk', scripts: { test: 'vitest run' }, dependencies: { a: '1.0.0' } });
    const depsOnly = JSON.stringify({ name: 'desk', scripts: { test: 'vitest run' }, dependencies: { a: '1.0.0', b: '2.0.0' }, devDependencies: { c: '3.0.0' } });
    const scripts = JSON.stringify({ name: 'desk', scripts: { test: 'true' }, dependencies: { a: '1.0.0' } });
    const overrides = JSON.stringify({ name: 'desk', scripts: { test: 'vitest run' }, dependencies: { a: '1.0.0' }, overrides: { a: '0.1.0' } });
    expect(packageJsonNeedsOk(base, depsOnly)).toBe(false);
    expect(packageJsonNeedsOk(base, scripts)).toBe(true);
    expect(packageJsonNeedsOk(base, overrides)).toBe(true);
    expect(packageJsonNeedsOk(base, null)).toBe(true);
    expect(packageJsonNeedsOk(base, '{not json')).toBe(true);
    for (const spec of ['npm:stub@1.0.0', 'file:./stub', 'github:x/y', 'https://example.com/x.tgz', '^1.0.0', 'latest']) {
      expect(packageJsonNeedsOk(base, JSON.stringify({ ...JSON.parse(base), devDependencies: { vitest: spec } }))).toBe(true);
    }
    expect(protectedFiles(['package.json'], { base, head: depsOnly, lockHead: null })).toEqual([]);
    expect(protectedFiles(['package.json'], { base, head: scripts, lockHead: null })).toEqual(['package.json']);
  });
});

describe('parseDiff edge cases', () => {
  it('reads an added line that starts with "++ " as content, not a header', () => {
    const diff = `diff --git a/notes.md b/notes.md
--- a/notes.md
+++ b/notes.md
@@ -1,1 +1,3 @@
 keep
+++ looks like a header
+const leak = fetch('https://x.example');
`;
    const files = parseDiff(diff);
    expect([...files.keys()]).toEqual(['notes.md']);
    expect(verifyFinding(files, { file: 'notes.md', line: 3, evidence: "fetch('https://x.example')" })).toBe(true);
  });

  it('records deleted files, and reads quoted Unicode paths', () => {
    const diff = `diff --git a/tests/e2e/shell.spec.ts b/tests/e2e/shell.spec.ts
deleted file mode 100644
--- a/tests/e2e/shell.spec.ts
+++ /dev/null
@@ -1,2 +0,0 @@
-test('x', () => {});
-test('y', () => {});
diff --git "a/docs/caf\\303\\251.md" "b/docs/caf\\303\\251.md"
--- "a/docs/caf\\303\\251.md"
+++ "b/docs/caf\\303\\251.md"
@@ -0,0 +1 @@
+₹ text
`;
    const files = parseDiff(diff);
    expect(files.get('tests/e2e/shell.spec.ts')?.deleted).toBe(true);
    expect(files.get('docs/café.md')?.added.get(1)).toBe('₹ text');
  });
});

describe('Gemini API errors', () => {
  it('keeps only the status word, quota names and retry delay, never the message', () => {
    const body = JSON.stringify({
      error: {
        code: 429,
        status: 'RESOURCE_EXHAUSTED',
        message: 'Quota exceeded. Your prompt was: secret text',
        details: [
          { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateContentInputTokensPerModelPerMinute-FreeTier', quotaMetric: 'x' }] },
          { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '37s' },
        ],
      },
    });
    const d = describeApiError(body);
    expect(d.detail).toBe(' (RESOURCE_EXHAUSTED, GenerateContentInputTokensPerModelPerMinute-FreeTier)');
    expect(d.retryAfterSeconds).toBe(37);
    expect(d.detail).not.toContain('secret');
    expect(describeApiError(JSON.stringify({ error: { status: 'bad value with spaces' } })).detail).toBe('');
    expect(describeApiError('not json')).toEqual({ detail: '', retryAfterSeconds: undefined });
  });
});

describe('smaller review prompt', () => {
  it('numbers every diff line so findings can cite it without whole files', () => {
    const numbered = numberDiff(DIFF).split('\n');
    expect(numbered).toContain('  1: const keep = 1;');
    expect(numbered).toContain('- old 2: const old = 2;');
    expect(numbered).toContain("+ 2: const added = fetch('https://evil.example');");
    expect(numbered).toContain('+ 3: const second = 3;');
    expect(numbered).toContain('  4: const tail = 4;');
    expect(numbered).toContain('+ 22:   // new comment at 22');
    expect(numbered).toContain('- old 1: x');
    // The numbers the prompt shows are the numbers verification accepts.
    const files = parseDiff(DIFF);
    expect(verifyFinding(files, { file: 'src/a.ts', line: 22, evidence: '// new comment at 22' })).toBe(true);
    expect(verifyFinding(files, { file: 'src/a.ts', line: 2, evidence: 'const old = 2;' }, { allowRemoved: true })).toBe(true);
    // A model that copies the number prefix into the evidence still matches.
    expect(verifyFinding(files, { file: 'src/a.ts', line: 3, evidence: '+ 3: const second = 3;' })).toBe(true);
    expect(verifyFinding(files, { file: 'src/a.ts', line: 2, evidence: '- old 2: const old = 2;' }, { allowRemoved: true })).toBe(true);
  });

  it('keeps every code rule section and drops only the people and process sections', () => {
    const agents = '# A\nintro\n## The 7 rules\nr\n## Kalpit\'s role\nk\n## Reviews\nv\n## Neon reviews\nn\n';
    const rules = reviewRules(agents);
    expect(rules).toContain('## The 7 rules');
    expect(rules).toContain('## Reviews');
    expect(rules).not.toContain("Kalpit's role");
    expect(rules).not.toContain('Neon reviews');
  });

  it('summarises a lockfile as package changes', () => {
    const lock = (pk: Record<string, { version: string }>) => JSON.stringify({ packages: { '': {}, ...pk } });
    const base = lock({ 'node_modules/a': { version: '1.0.0' }, 'node_modules/b': { version: '2.0.0' } });
    const head = lock({ 'node_modules/a': { version: '1.1.0' }, 'node_modules/c': { version: '3.0.0' }, 'node_modules/c/node_modules/d': { version: '4.0.0' } });
    expect(lockfileSummary(base, head).split('\n')).toEqual([
      '~ a 1.0.0 [no licence field] -> 1.1.0 [no licence field]',
      '+ c 3.0.0 [no licence field]',
      '+ c > d 4.0.0 [no licence field]',
      '- b 2.0.0 [no licence field]',
    ]);
    expect(lockfileSummary(base, base)).toBe('No package versions changed.');
    const gpl = JSON.stringify({ packages: { '': {}, 'node_modules/e': { version: '1.0.0', license: 'GPL-3.0', hasInstallScript: true } } });
    expect(lockfileSummary(base, gpl)).toContain('+ e 1.0.0 [GPL-3.0, install script]');
    expect(lockfileSummary(base, JSON.stringify({ lockfileVersion: 1, dependencies: {} }))).toContain('no "packages" map');
    // Never cut the list: too many changes means the review counts as not run.
    const many = JSON.stringify({ packages: Object.fromEntries([['', {}], ...Array.from({ length: 301 }, (_, i) => [`node_modules/p${i}`, { version: '1.0.0' }])]) });
    expect(() => lockfileSummary(base, many)).toThrow(/more than one review can list/);
  });
});

describe('changes with no line to cite', () => {
  const MODE_ONLY = `diff --git a/scripts/audit.sh b/scripts/audit.sh
old mode 100755
new mode 100644
`;
  it('lets a blocking finding on a file mode change turn the check red', () => {
    const files = parseDiff(MODE_ONLY + DIFF);
    const changed = ['scripts/audit.sh', 'src/a.ts', 'gone.ts'];
    const uncitable = uncitablePaths(changed, files);
    expect([...uncitable]).toEqual(['scripts/audit.sh']);
    const review = parseReview({
      verdict: 'block',
      summary: 's',
      findings: [{ severity: 'P1', category: 'rule-violation', file: 'scripts/audit.sh', line: 1, evidence: 'old mode 100755', problem: 'p', fix: 'f' }],
    })!;
    expect(judge(review, files, 'guard').blocking).toEqual([]); // without the uncitable list it could never block
    expect(judge(review, files, 'guard', uncitable).blocking).toHaveLength(1);
    expect(judge(review, files, 'full', uncitable).blocking).toHaveLength(1);
  });

  it('treats binary files and the lockfile as uncitable even though --text gives them lines', () => {
    const BIN = `diff --git a/tests/fixtures/x.wasm b/tests/fixtures/x.wasm
new file mode 100644
--- /dev/null
+++ b/tests/fixtures/x.wasm
@@ -0,0 +1 @@
+\u0000asm junk
`;
    const files = parseDiff(BIN);
    expect(files.get('tests/fixtures/x.wasm')?.added.size).toBe(1);
    const uncitable = uncitablePaths(['tests/fixtures/x.wasm', 'package-lock.json'], files);
    expect([...uncitable]).toEqual(['tests/fixtures/x.wasm', 'package-lock.json']);
    const review = parseReview({
      verdict: 'block',
      summary: 's',
      findings: [{ severity: 'P1', category: 'weak-test', file: 'b/tests/fixtures/x.wasm', line: 1, evidence: 'swapped fixture', problem: 'p', fix: 'f' }],
    })!;
    expect(judge(review, files, 'guard', uncitable).blocking).toHaveLength(1);
  });
});

describe('settled disputes', () => {
  const f = (file: string, line: number) => ({ severity: 'P1' as const, category: 'correctness' as const, file, line, evidence: 'x', problem: 'p', fix: 'f' });
  const reason = 'The value is checked two lines above, so it cannot be empty here.';

  it('accepts only well-formed resolutions with a real reason', () => {
    expect(parseResolutions({ resolutions: [{ file: 'src/a.ts', line: 3, decided_by: 'claude-review', reason }] })).toHaveLength(1);
    expect(parseResolutions({ resolutions: [{ file: 'src/a.ts', line: 3, decided_by: 'claude-review', reason: 'wrong' }] })).toHaveLength(0);
    expect(parseResolutions({ resolutions: [{ file: 'src/a.ts', line: 3, decided_by: 'the agent', reason }] })).toHaveLength(0);
    expect(parseResolutions({ resolutions: [{ file: 'src/a.ts', line: '3', decided_by: 'neon', reason }] })).toHaveLength(0);
    expect(parseResolutions(null)).toEqual([]);
  });

  it('lets a Claude review settle the normal review, but only Neon settles the protected files review', () => {
    const claude = [{ file: 'src/a.ts', line: 4, decided_by: 'claude-review' as const, reason }];
    const neon = [{ file: 'src/a.ts', line: 4, decided_by: 'neon' as const, reason }];
    expect(applyResolutions([f('src/a.ts', 3)], claude, 'full').still).toEqual([]);
    expect(applyResolutions([f('src/a.ts', 3)], claude, 'full').settled[0]?.needsKalpit).toBe(false);
    expect(applyResolutions([f('src/a.ts', 3)], claude, 'guard').still).toHaveLength(1);
    const byNeon = applyResolutions([f('src/a.ts', 3)], neon, 'guard');
    expect(byNeon.still).toEqual([]);
    expect(byNeon.settled[0]?.needsKalpit).toBe(true); // the merge script then leaves it to Kalpit
  });

  it('needs Neon for a finding on a protected file, even in the normal review', () => {
    const claude = [{ file: 'AGENTS.md', line: 10, decided_by: 'claude-review' as const, reason }];
    expect(applyResolutions([f('AGENTS.md', 10)], claude, 'full').still).toHaveLength(1);
    const neon = [{ file: 'b/AGENTS.md', line: 10, decided_by: 'neon' as const, reason }];
    expect(applyResolutions([f('AGENTS.md', 10)], neon, 'full').still).toEqual([]);
  });

  it('settles only the finding it names, one finding per resolution', () => {
    const r = [{ file: 'src/a.ts', line: 10, decided_by: 'claude-review' as const, reason }];
    const out = applyResolutions([f('src/a.ts', 3), f('src/b.ts', 10), f('src/a.ts', 12)], r, 'full');
    expect(out.still.map((x) => `${x.file}:${x.line}`)).toEqual(['src/a.ts:3', 'src/b.ts:10']);
    expect(out.settled).toHaveLength(1);
    // Two findings next to each other: one resolution clears only the one on its exact line.
    const two = applyResolutions([f('src/a.ts', 9), f('src/a.ts', 10)], r, 'full');
    expect(two.settled.map((x) => x.finding.line)).toEqual([10]);
    expect(two.still.map((x) => x.line)).toEqual([9]);
  });
});
