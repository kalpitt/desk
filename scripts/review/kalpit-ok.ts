// "Kalpit OK" check. A PR that touches a protected file (scripts/review/protected.ts) stays red until Kalpit
// adds the label kalpit-ok. A new push removes the label, so the OK always covers the commits Kalpit saw.
// Agents use Kalpit's GitHub account, so GitHub cannot tell who added the label: AGENTS.md forbids agents
// to add it, and .claude/settings.json denies the commands. This catches mistakes, not a determined agent.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { GitHub } from './github.ts';
import { type PackageFiles, protectedFiles } from './protected.ts';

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
  // --no-renames lists a moved file under its old path too, so moving a protected file out of the list counts.
  const changed = execFileSync('git', ['diff', '--name-only', '--no-renames', `${env('BASE_SHA')}...${env('HEAD_SHA')}`], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);
  const show = (sha: string, file: string): string | null => {
    try {
      return execFileSync('git', ['show', `${sha}:${file}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    } catch {
      return null;
    }
  };
  let pkg: PackageFiles | undefined;
  if (changed.includes('package.json') || changed.includes('package-lock.json')) {
    let base: string;
    try {
      base = execFileSync('git', ['merge-base', env('BASE_SHA'), env('HEAD_SHA')], { cwd: ROOT, encoding: 'utf8' }).trim();
    } catch {
      console.error('Could not find where this PR branched from develop, so package.json cannot be compared. Kalpit OK is needed.');
      process.exit(1);
    }
    pkg = { base: show(base, 'package.json'), head: show(env('HEAD_SHA'), 'package.json'), lockHead: show(env('HEAD_SHA'), 'package-lock.json') };
  }
  const touched = protectedFiles(changed, pkg);
  if (touched.length === 0) {
    console.log('No protected files changed. Kalpit OK is not needed.');
    return;
  }
  console.log(`Protected files changed:\n  ${touched.join('\n  ')}`);

  // Only adding or removing a label can pass this check. Opening, reopening or pushing always clears any
  // earlier OK, because it may not cover the commits now in the PR (commits can arrive while a PR is closed).
  if (action !== 'labeled' && action !== 'unlabeled') {
    await gh.removeLabel(pr, OK_LABEL);
    await gh.ensureLabel(OK_LABEL, '0e8a16', 'Kalpit has looked at the protected files in this PR (removed on every push)');
    console.error(`This PR changes protected files. It waits until Kalpit adds the ${OK_LABEL} label (any earlier one was removed).`);
    process.exit(1);
  }
  const labels = await gh.labels(pr);
  if (!labels.includes(OK_LABEL)) {
    console.error(`This PR changes protected files. It waits until Kalpit adds the ${OK_LABEL} label.`);
    process.exit(1);
  }
  const allowed = (process.env.OK_LABEL_ACTOR || 'kalpitt').toLowerCase();
  const events = await gh.all<{ event: string; label?: { name: string }; actor?: { login: string } }>(`/issues/${pr}/events`);
  const last = events.filter((e) => e.event === 'labeled' && e.label?.name === OK_LABEL).at(-1);
  if (last?.actor?.login.toLowerCase() !== allowed) {
    console.error(`The ${OK_LABEL} label was added by ${last?.actor?.login ?? 'someone unknown'}, not ${allowed}.`);
    process.exit(1);
  }
  console.log(`Kalpit OK: ${allowed} added the ${OK_LABEL} label after the last push.`);
}

if (import.meta.main) await main();
