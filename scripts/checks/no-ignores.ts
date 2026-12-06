// AGENTS.md rule 1: no "ignore this rule" comments and no skipped or focused tests.
// Scans code, tests, config and public files. Docs may mention the markers, so they are not scanned.
import { join } from 'node:path';
import { finish, read, rel, ROOT, walk } from './lib.ts';

const MARKERS: [RegExp, string][] = [
  [/vale\s+(off|on)\b/i, 'Vale off/on comment'],
  [/eslint-disable/, 'eslint-disable comment'],
  [/@ts-(ignore|expect-error|nocheck)/, 'TypeScript ignore comment'],
  [/impeccable-disable/, 'Impeccable ignore comment'],
  [/stylelint-disable|prettier-ignore|biome-ignore|[cv]8 ignore|istanbul ignore|lhci-ignore/, 'tool ignore comment'],
  [/\b(test|it|describe|suite|bench)\.(skip|only|fixme|todo|skipIf|runIf|fails)\b/, 'skipped, focused or unfinished test'],
  [/\b(xit|xdescribe|fit|fdescribe)\s*\(/, 'skipped or focused test'],
  [/\btest\.fail\b/, 'test marked as expected to fail'],
];

// This file lists the markers, so it is the one place they may appear.
const SELF = 'scripts/checks/no-ignores.ts';
const DIRS = ['src', 'tests', 'scripts', 'public', '.github', '.vale/styles/config'];
const ROOT_FILES = ['package.json', 'playwright.config.ts', 'vitest.config.ts', 'wrangler.jsonc', '.vale.ini', 'lighthouserc.json'];

const files = [
  ...(await Promise.all(DIRS.map((d) => walk(join(ROOT, d), (p) => !/\.(png|jpe?g|woff2?|zip|pdf)$/i.test(p))))).flat(),
  ...ROOT_FILES.map((f) => join(ROOT, f)),
];
const problems: string[] = [];
for (const f of files) {
  if (rel(f) === SELF) continue;
  let text: string;
  try {
    text = await read(f);
  } catch {
    continue;
  }
  text.split('\n').forEach((line, i) => {
    for (const [re, what] of MARKERS) if (re.test(line)) problems.push(`${rel(f)}:${i + 1}: ${what}: ${line.trim()}`);
  });
}
finish('No ignore comments or skipped tests', problems);
