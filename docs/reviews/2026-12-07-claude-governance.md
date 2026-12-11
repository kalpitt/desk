# Claude governance review, 7 Dec 2026

A fresh review of the whole governance setup on `develop` at `80f75b4`, before tool building starts. Live GitHub settings were read through the API on 7 Dec 2026, 20:30 UTC. The production Environment could not be read (the proxy refuses that path), so its finding is a "please check".

Kalpit's test: governance gets smaller, AGENTS.md stays short, one source of truth, hard rules live in GitHub or Claude settings rather than prose. So this review prefers cutting over adding.

## 1. Gaps (fix before tools)

| # | Gap | Evidence | Fix | Cost |
| --- | --- | --- | --- | --- |
| G1 | **main does not require an approval.** Anyone with Write (the agent account) can merge develop into main with one API call. Only `scripts/merge-into-develop.sh` checks Kalpit's approval, and agents can skip a script. The deploy approval is then the only gate. | Ruleset "Protect Main": `required_approving_review_count: 0` | Kalpit: Protect Main, required approvals **1** (stale approvals are already dismissed). | 1 setting |
| G2 | **An approval on develop survives new commits.** After Kalpit approves a PR that changes a protected file, the agent can push more commits and merge without him seeing them. | Ruleset "Protect develop": `dismiss_stale_reviews_on_push: false` | Kalpit: Protect develop, tick **Dismiss stale pull request approvals when new commits are pushed**. Tool PRs are not affected (they need no approval). | 1 setting |
| G3 | **A branch can read the review secrets.** Workflows on `pull_request` run from the PR's own branch. A branch that edits `claude-review.yml` or `ci.yml` runs its edited copy with `CLAUDE_CODE_OAUTH_TOKEN` and `GEMINI_API_KEY`. CODEOWNERS stops the merge, not the run. Risk: an agent misled by a web page or a package README. | `.github/workflows/claude-review.yml` lines 8-11, 42, 52 | Option A: run the review on `pull_request_target`. GitHub then always uses the workflow from `main`, so a branch cannot change it. Since 2 Dec 2026 GitHub blocks `pull_request_target` in public repos by default, so Kalpit allows it for this one workflow file. It reverses decision N3, and needs one test PR to confirm the required check still shows on the PR. Option B: accept the risk; revoke the token if anything looks wrong. | Workflow change + 1 setting |
| G4 | **Please check: production may accept deploys from any branch.** If the Environment has no branch rule, a workflow on any branch can ask for a production deploy. Kalpit is not the one who triggered it, so he can approve it, and one habitual click hands that branch the Cloudflare token. | Not readable from here | Kalpit: production Environment, **Deployment branches and tags** = Selected, `main` only. | 1 setting |
| G5 | **CI trusts `package.json` scripts, which are not protected.** CI runs `npm run typecheck`, `npm test`, `npm run build`. Changing `"test"` to `"vitest run --passWithNoTests"` or `"true"` relies on the Claude review to notice. | `.github/workflows/ci.yml` lines 31-33; `.github/CODEOWNERS` lines 3-4 | CI calls the tools directly (`npx tsc --noEmit`, `npx vitest run`, `node scripts/build.ts`). Then package.json scripts cannot weaken CI, and adding a package still never waits for Kalpit. | 4 lines in ci.yml |

No gap found in the privacy promise itself: the CSP in `public/_headers` allows only this site and the Cloudflare counter, and `tests/e2e/headers.spec.ts` (protected) checks it on served pages.

## 2. Things that would slow tool building

| # | Slowdown | Evidence | Fix |
| --- | --- | --- | --- |
| S1 | A tool that needs a new shared message or error code changes `src/site/copy.ts`, which is protected, so that tool PR waits for Kalpit. Same for small fixes in `layout.ts` and `tool-page.ts`. | `.github/CODEOWNERS` lines 32-35 | Remove `copy.ts`, `layout.ts`, `tool-page.ts` from CODEOWNERS. The promise text and banned words stay guarded by `tests/unit/copy.test.ts` (protected). Keep `pages.ts` (privacy page). |
| S2 | Three reviewers per PR: Claude review, Hydrogen inside it, and optional agy `audit.sh --pr --post`. Hydrogen's free API often answers 429 or 503, adds a 20 s retry, a secret and a 59-line script, and Claude must rule on each of its findings. | `scripts/hydrogen.ts`; `claude-review.yml` lines 38-47, 70-73; `scripts/audit.sh` lines 7-8, 33-40, 66-69 | Keep one per-PR reviewer (Claude). Use a second model at milestones only: agy checkpoint audit + Neon. Delete Hydrogen from CI and the `--pr` mode of `audit.sh` (and the Mac launchd runner). |
| S3 | Every Claude review runs on Kalpit's own Claude Pro plan, so a busy day of tool PRs uses the same limits as his own chats. | `claude-review.yml` line 52 | No change now. Watch it in the first batch; if it bites, move the review to an API key with a spend cap. |

## 3. What can be deleted (once G1 and G2 are set)

| # | Cut | Why it is safe | Lines |
| --- | --- | --- | --- |
| C1 | `scripts/merge-into-develop.sh` | Every check it makes is now enforced by GitHub: required checks (all CI jobs are required), CODEOWNERS for workflow files, Kalpit's approval on main (G1), stale approvals dismissed (G2). Agents merge with one command: `gh api -X PUT repos/kalpitt/desk/pulls/<n>/merge -f merge_method=squash -f sha=<head sha>` (merge method `merge` into main). | -54 |
| C2 | The 18-entry `deny` list and the `allow` line in `.claude/settings.json` | They repeat `guard.sh`, and GitHub already blocks pushes to main, force pushes on develop/main and settings changes for the agent account. Keep `guard.sh`: it still matters on the Mac, where threads act as Kalpit's admin account. Note: auto mode refuses agent edits to this deny list, so Kalpit merges this one. | about -22 |
| C3 | Hydrogen in CI (`scripts/hydrogen.ts`, its step and prompt lines, the `hydrogen` part of the JSON schema), then delete the `GEMINI_API_KEY` secret | See S2 | about -80 |
| C4 | `audit.sh --pr` and `--post` | See S2. Keeps the checkpoint audit. | about -30 |
| C5 | Checkpoint template rows 1 and 2 | GitHub already refuses the merge if a required check failed, and the Claude review is required on every develop PR. | -2 |
| C6 | Stale comments: "Changing this file is a P1 review finding" in `ci.yml`, `_headers`, `wrangler.jsonc`; `checkpoint.yml` points at a section AGENTS.md no longer has; AGENTS.md lines 34, 37 and 45 describe the merge script and Hydrogen. | Out of date since CODEOWNERS | small |

Net effect if all of section 3 is done: about 190 fewer governance lines, one reviewer per PR, and every hard rule in GitHub settings. AGENTS.md drops about 4 lines.

Optional speed-up: turn on **Allow auto-merge** in the repo. An agent then asks GitHub once to merge when checks pass, instead of waiting and coming back.

## 4. Order

1. Kalpit, 2 minutes in GitHub settings: G1, G2, G4.
2. One PR (Kalpit merges, it touches protected files): G5, S1, C1-C6. If Kalpit picks option A for G3, the same PR changes the review trigger, after a test PR.
3. Neon checks this review (`docs/reviews/REVIEW-PACK-NEON-GOVERNANCE.md`). Then tools.
