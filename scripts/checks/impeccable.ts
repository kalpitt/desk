// Impeccable design checks on sample pages (every page on a release PR, see serve.ts), served by wrangler dev so element rules (contrast,
// tiny text, nesting) run on the real layout. Inline ignore comments are not honoured (AGENTS.md rule 1).
import { spawnSync } from 'node:child_process';
import { finish, ROOT } from './lib.ts';
import { BASE, checkedPaths, serve } from './serve.ts';

const stop = await serve();
const problems: string[] = [];
try {
  for (const path of checkedPaths()) {
    const r = spawnSync('npx', ['impeccable', 'detect', '--no-inline-ignores', `${BASE}${path}`], { cwd: ROOT, encoding: 'utf8' });
    process.stdout.write(`${path}: exit ${r.status}\n`);
    if (r.status !== 0) problems.push(`${path}: Impeccable exit ${r.status}\n${(r.stdout + r.stderr).trim()}`);
  }
  // Files too, for rules that read CSS and JS.
  const files = spawnSync('npx', ['impeccable', 'detect', '--no-inline-ignores', 'dist/'], { cwd: ROOT, encoding: 'utf8' });
  if (files.status !== 0) problems.push(`dist/: Impeccable exit ${files.status}\n${(files.stdout + files.stderr).trim()}`);
} finally {
  stop();
}
finish('Impeccable', problems);
