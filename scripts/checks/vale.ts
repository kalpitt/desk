// Vale with the ai-tells style on every built page. Fails on any alert at warning level or above:
// Vale's own exit code only counts errors, so warnings would otherwise pass silently.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { finish, rel, ROOT, walk } from './lib.ts';

const pages = await walk(join(ROOT, 'dist'), (p) => p.endsWith('.html'));
if (pages.length < 3) finish('Vale', [`dist/ has ${pages.length} page(s): run npm run build first`]);
const r = spawnSync(join(ROOT, '.vale/bin/vale'), ['--output=JSON', '--minAlertLevel=warning', ...pages.map(rel)], { cwd: ROOT, encoding: 'utf8' });
let alerts: Record<string, { Line: number; Message: string; Check: string; Severity: string }[]>;
try {
  alerts = JSON.parse(r.stdout || 'null') ?? {};
} catch {
  finish('Vale', [`Vale did not return JSON (exit ${r.status}): ${(r.stderr || r.stdout).slice(0, 500)}`]);
  process.exit(1);
}
if (r.error || (r.status !== 0 && Object.keys(alerts).length === 0)) {
  finish('Vale', [`Vale could not run (exit ${r.status}): ${r.stderr.slice(0, 500)}`]);
}
const problems = Object.entries(alerts).flatMap(([file, list]) => list.map((a) => `${file}:${a.Line} ${a.Severity} ${a.Check}: ${a.Message}`));
finish('Vale', problems);
