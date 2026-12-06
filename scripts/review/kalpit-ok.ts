// "Kalpit OK" check. A PR that touches a protected file (scripts/review/protected.ts) stays red until Kalpit
// adds the label kalpit-ok. A new push removes the label, so the OK always covers the commits Kalpit saw.
// Agents use Kalpit's GitHub account, so GitHub cannot tell who added the label: AGENTS.md forbids agents
// to add it, and .claude/settings.json denies the commands. This catches mistakes, not a determined agent.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { GitHub } from './github.ts';
import { protectedFiles } from './protected.ts';

export const OK_LABEL = 'kalpit-ok';
const ROOT = join(import.meta.dirname, '../..');

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name}`);
  return v;
}

async function main() {
  const gh = new GitHub(env('GITHUB_REPOSITORY'), env('GITHUB_TOKEN'));
  const pr = Number(env('PR_NUMBER'));
  const action = env('EVENT_ACTION');
  const changed = execFileSync('git', ['diff', '--name-only', `${env('BASE_SHA')}...${env('HEAD_SHA')}`], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);
  const touched = protectedFiles(changed);
  if (touched.length === 0) {
    console.log('No protected files changed. Kalpit OK is not needed.');
    return;
  }
  console.log(`Protected files changed:\n  ${touched.join('\n  ')}`);

  if (action === 'synchronize') {
    // New commits: any earlier OK does not cover them.
    await gh.removeLabel(pr, OK_LABEL);
    console.error(`New commits were pushed, so the ${OK_LABEL} label was removed. Kalpit adds it again after looking.`);
    process.exit(1);
  }
  const labels = await gh.labels(pr);
  if (!labels.includes(OK_LABEL)) {
    await gh.ensureLabel(OK_LABEL, '0e8a16', 'Kalpit has looked at the protected files in this PR (removed on every push)');
    console.error(`This PR changes protected files. It waits until Kalpit adds the ${OK_LABEL} label.`);
    process.exit(1);
  }
  console.log(`Kalpit OK: the ${OK_LABEL} label is on this PR and no commits came after it.`);
}

if (import.meta.main) await main();
