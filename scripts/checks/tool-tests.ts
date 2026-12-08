// Every tool has its own browser test: tests/e2e/<folder>.spec.ts, which checks that nothing left the page
// (expectClean from tests/e2e/helpers.ts). What the test checks beyond that is for the review (AGENTS.md rule 2).
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { finish, read, ROOT } from './lib.ts';

const problems: string[] = [];
for (const dir of readdirSync(join(ROOT, 'src/tools')).sort()) {
  if (dir.startsWith('_') || !statSync(join(ROOT, 'src/tools', dir)).isDirectory()) continue;
  const spec = join(ROOT, 'tests/e2e', `${dir}.spec.ts`);
  if (!existsSync(spec)) problems.push(`src/tools/${dir} has no browser test: add tests/e2e/${dir}.spec.ts`);
  else if (!(await read(spec)).includes('expectClean(')) problems.push(`tests/e2e/${dir}.spec.ts never calls expectClean(): check that nothing leaves the page`);
}
finish('Tool tests', problems);
