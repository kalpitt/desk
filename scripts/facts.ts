// Numbers shown on the wait screen (docs/design/wait-screen.md), counted from the repo, never typed.
// Run `node scripts/facts.ts` after adding or removing a tool's tests; it rewrites src/site/facts.json.
// CI (scripts/checks/facts.ts) fails when the file is out of date. The site build only reads the file:
// it never runs a test runner.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
export const FACTS_FILE = join(ROOT, 'src/site/facts.json');

export type Facts = Record<string, { tests: number }>;

interface PwSuite {
  title: string;
  file: string;
  specs?: { title: string }[];
  suites?: PwSuite[];
}

/** Unique test cases per file. A Playwright test that runs in 5 projects counts once. */
function playwrightCounts(): Map<string, number> {
  const out = execFileSync('npx', ['playwright', 'test', '--list', '--reporter=json'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const report = JSON.parse(out) as { suites: PwSuite[] };
  const titles = new Map<string, Set<string>>();
  const visit = (s: PwSuite, path: string[]) => {
    const file = basename(s.file);
    for (const spec of s.specs ?? []) {
      const set = titles.get(file) ?? new Set<string>();
      set.add([...path, spec.title].join(' > '));
      titles.set(file, set);
    }
    for (const child of s.suites ?? []) visit(child, [...path, child.title]);
  };
  for (const s of report.suites) visit(s, []);
  return new Map([...titles].map(([f, set]) => [f, set.size]));
}

/** Unique test cases per file, from Vitest's own list (no regex over the source). */
function vitestCounts(): Map<string, number> {
  const dir = mkdtempSync(join(tmpdir(), 'desk-facts-'));
  try {
    const json = join(dir, 'list.json');
    execFileSync('npx', ['vitest', 'list', `--json=${json}`], { cwd: ROOT, stdio: 'ignore' });
    const list = JSON.parse(readFileSync(json, 'utf8')) as { name: string; file: string }[];
    const titles = new Map<string, Set<string>>();
    for (const t of list) {
      const file = basename(t.file);
      const set = titles.get(file) ?? new Set<string>();
      set.add(t.name);
      titles.set(file, set);
    }
    return new Map([...titles].map(([f, set]) => [f, set.size]));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Tests per tool: tests/unit/<slug>.test.ts plus tests/e2e/<slug>.spec.ts. Test-only tools (folders starting with _) are left out. */
export function countFacts(): Facts {
  const unit = vitestCounts();
  const e2e = playwrightCounts();
  const facts: Facts = {};
  for (const dir of readdirSync(join(ROOT, 'src/tools')).sort()) {
    if (dir.startsWith('_') || !statSync(join(ROOT, 'src/tools', dir)).isDirectory()) continue;
    const tests = (unit.get(`${dir}.test.ts`) ?? 0) + (e2e.get(`${dir}.spec.ts`) ?? 0);
    if (tests > 0) facts[dir] = { tests };
  }
  return facts;
}

export const formatFacts = (f: Facts) => `${JSON.stringify(f, null, 2)}\n`;

if (import.meta.main) {
  const facts = countFacts();
  writeFileSync(FACTS_FILE, formatFacts(facts));
  console.log(`Wrote ${FACTS_FILE}:`);
  for (const [slug, f] of Object.entries(facts)) console.log(`  ${slug}: ${f.tests} tests`);
}
