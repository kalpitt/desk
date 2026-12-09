// The numbers on the wait screen must match the tests in the repo ("no fake numbers", AGENTS.md "Voice").
// src/site/facts.json is written by `node scripts/facts.ts`; this check recounts and compares.
import { readFileSync } from 'node:fs';
import { countFacts, FACTS_FILE, formatFacts } from '../facts.ts';
import { finish } from './lib.ts';

const problems: string[] = [];
const want = formatFacts(countFacts());
let have = '';
try {
  have = readFileSync(FACTS_FILE, 'utf8');
} catch {
  problems.push('src/site/facts.json is missing: run node scripts/facts.ts');
}
if (have && have !== want) problems.push(`src/site/facts.json is out of date: run node scripts/facts.ts and commit it.\nExpected:\n${want}`);
finish('Wait screen facts', problems);
