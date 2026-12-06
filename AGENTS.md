# AGENTS.md

Rules for every agent and every human working in this repo. Read this before you change anything. The full plan is in [docs/PLAN.md](docs/PLAN.md).

## What Desk is

Free everyday browser tools at desk.kalpit.me. Portfolio proof: "100+ tools built with AI agents, every one reliable, safe and tested." **Quality beats speed every time.**

## The 7 rules

1. **Stopping is success.** Stopping and escalating an unexpected problem or test failure to Kalpit is success, never failure. Never weaken, skip or delete a test or check to make it pass. Never add "ignore this rule" comments (no `eslint-disable`, `@ts-ignore`, `vale off`, skip markers or similar).
2. **Tests check real outcomes.** The file opens, is actually smaller, text stays selectable, Hindi and ₹ survive. Never just "a file came out".
3. **Test files are made up.** Never use real payslips, bank statements, PAN, Aadhaar or anyone's personal data. Generate fixtures or use clearly fake data.
4. **No secrets in code or logs.** Kalpit enters all keys himself. Never print, commit or echo a token, even a partial one.
5. **One tool frame.** A single shared ToolShell owns layout, buttons, wording and errors. Each tool supplies only its name, options and processing code. Do not build custom layout or error text inside a tool.
6. **Heavy work runs safely.** Heavy work runs in a background worker with a Cancel button, memory caps, zip-bomb and regex time limits, and cleaned (sanitised) SVG/HTML previews.
7. **Agents never merge into `main`.** Agent PRs go into `develop`, and the agent merges them itself with `scripts/merge-into-develop.sh` once every required check and the AI reviews pass. Kalpit is not in the loop per PR. Only Kalpit merges `develop` → `main`, through checkpoint PRs. Never weaken, skip or delete a check or test on any branch. See [Branches and merging](#branches-and-merging).

## Fixed decisions you must not change

Ask Kalpit before going against any of these.

- **Repo:** public, `kalpitt/desk`, written from scratch. Do not reuse code or patterns from Kalpit's other repos (Switch Karle, kalpit.me, etc.).
- **NEVER turn on GitHub Pages** for this repo. It would take over kalpit.me/desk, which must stay a redirect page on kalpit.me.
- **Hosting:** Cloudflare Workers Static Assets at desk.kalpit.me. Deploy only from `main`, through the GitHub `production` Environment: every deploy waits for Kalpit's Approve click. Never approve a deployment yourself. The agent Cloudflare token can deploy Desk only: no DNS or zone rights.
- **Privacy promise:** "Your files never leave your device."
  - Files and text are processed only in the browser. No uploads, no server-side processing.
  - No cookies, no trackers. One cookie-free counter: Cloudflare Web Analytics.
  - All libraries are self-hosted. No CDNs, no third-party fonts or scripts at runtime.
  - Strict Content-Security-Policy header.
- **Licences:** dependencies must be MIT, Apache-2.0, BSD, ISC or 0BSD. Fonts may be OFL-1.1 (ship the licence in `/licenses`). Specifically never use MuPDF, Ghostscript WASM builds, heic2any, or libavif before 1.3.0 (so not the npm `@jsquash/avif` build).
- **Scope:** the launch tools are in [docs/LAUNCH-50.md](docs/LAUNCH-50.md). No India finance calculators (they belong to Switch Karle), no audio/video tools, no AI tools at launch. Not at launch: HEIC, AVIF output, OCR, Word ↔ PDF. Tool URLs are flat (`/merge-pdf`).
- **Design: "Paper desk".** Warm grid-paper edges. Tools are index cards in the directory only. The work area is clean, flat and white. A rubber stamp appears on finish (MERGED, COMPRESSED...). Fonts: Bricolage Grotesque for headings, IBM Plex Sans for body (`latin-ext` subset, for ₹), system monospace for numbers. No glass, gradients, glows or heavy shadows.
- **Voice:** plain, short, specific.
  - The desk metaphor appears only in signature spots: home ("Drop a file on the desk."), empty state, 404, footer ("Built by Kalpit at his desk in Bengaluru").
  - Banned words and patterns: seamless, effortless, powerful, supercharge, elevate, "Oops", exclamation marks, emoji in the interface, fake numbers.

## How to work

- Work on a branch and open a pull request **into `develop`**. Never into `main`.
- One tool per PR where possible, kept inside that tool's folder.
- How the code fits together, and how to add a tool: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- Before you push: `npm ci --ignore-scripts`, `npm run typecheck`, `npm test`, `npm run test:e2e`. Never install with scripts enabled.
- If a rule here blocks you, stop and ask Kalpit. Do not work around it.

## Kalpit's role

Kalpit is the product owner, not a code reviewer (decided 2026-12-06). He is never a step in a single PR. He:

- makes product decisions (what to build, wording, design direction);
- approves each `develop` → `main` checkpoint (go-live) from a plain summary, screenshots and a preview link;
- approves each production deploy in the GitHub `production` Environment;
- does one-time setup (keys, rulesets, Environment, Cloudflare).
- now and then, pastes a dispute pack into the Gemini app and Neon's answer back on the PR (only for disputes on protected files, or ones Hydrogen keeps after re-judging; [DISPUTES.md](docs/reviews/DISPUTES.md)).

Ask him only for those. Everything else, agents decide with the checks and reviews below.

## Branches and merging

| Branch | What it is | Who merges into it |
| --- | --- | --- |
| `main` | The live site. Every push deploys desk.kalpit.me. | **Kalpit only**, through checkpoint PRs from `develop` |
| `develop` | Integration branch. All agent work lands here first. Deploys nothing. | **The agent that opened the PR**, with `scripts/merge-into-develop.sh`, once every required check and the AI reviews pass |
| your branch | One PR's work | You |

- **Never merge, push or force-push to `main`.** Never open a PR into `main` except a checkpoint PR, and never merge one. `.claude/settings.json` denies pushing to `main` and every raw merge command; the only merge it allows is `scripts/merge-into-develop.sh`, which refuses any PR whose base is not `develop`. Those deny rules are a guardrail, not the real limit: agents use Kalpit's GitHub account, so GitHub cannot tell an agent from Kalpit. Treat the rule as absolute.
- **Never change branch protection, rulesets, required checks or CI to get a PR through**, on any branch. If a check blocks you, stop and tell Kalpit.
- **Merging into `develop`:** first post the Claude subagent review's verdict on the PR as a comment whose first line is `<!-- desk-claude-review sha=<head commit> verdict=pass -->` (only when it found no open P0/P1; never post it for a review you did not run). Then run `scripts/merge-into-develop.sh <number>`. It squash-merges only when the base is `develop`, the PR is open and mergeable, that verdict exists for the head commit, and every required check (including "Hydrogen review" and "Protected files review") passed on it. It refuses a PR that changes `.github/workflows/**`: ask Kalpit to merge that one, with a plain summary. Do not wait for Kalpit (decided 2026-12-06: `develop` deploys nothing; the checkpoint is his gate). If a review could not run (API error, quota used up), the PR waits. It never merges unreviewed. Never merge another thread's PR.
- **Checkpoints** (end of Phase 1, end of each batch, launch): an agent opens a `develop` → `main` PR with [the checkpoint template](.github/PULL_REQUEST_TEMPLATE/checkpoint.md), fills every readiness row with GREEN or RED and evidence, adds the plain summary, screenshots and preview link, and stops. Kalpit merges only when every row is GREEN. The checkpoint deep audit and his merge are the hard gate before anything goes live.
- **After launch only:** PRs that stay inside one tool's folder may reach `main` through a merge workflow that uses `GITHUB_TOKEN` and then starts the deploy explicitly (a `GITHUB_TOKEN` merge does not trigger other workflows by itself). The workflow then merges `main` back into `develop` so the two stay in step. Anything that touches shared code, tests, checks, headers, packages, CI, design, hosting or public copy still goes through `develop` and a checkpoint.

## Reviews

Kalpit is not a code reviewer. The AI review layers carry the technical review, so take their findings seriously and never work around them.

| Layer | When | How | Blocks on |
| --- | --- | --- | --- |
| Claude subagent review | Every PR | The thread that opens the PR runs a separate reviewer subagent on the diff with the [findings schema](docs/reviews/findings-schema.json) and posts its verdict on the PR. Not in CI (decided 2026-12-06: no API cost) | P0/P1 |
| Gemini 4 Hydrogen | Every PR into `develop` | Gemini API with a fixed JSON schema: [docs/reviews/HYDROGEN-PR-REVIEW.md](docs/reviews/HYDROGEN-PR-REVIEW.md) | P0/P1 with file and line evidence |
| Protected files review | PRs that change a protected file | A second, separate Hydrogen call with a narrow prompt ([GUARD-PROMPT.md](docs/reviews/GUARD-PROMPT.md)): does this weaken a check, a secret or deploy permission, or the privacy promise? | P0/P1 with file and line evidence (added or removed lines) |
| Deep audit | Every checkpoint | `scripts/audit.sh` (Hydrogen through agy) run by a local thread on Kalpit's Mac, prompt in [docs/reviews/AUDIT-PROMPT.md](docs/reviews/AUDIT-PROMPT.md), output `docs/reviews/<date>-audit.md` | P0/P1 at the checkpoint |
| Gemini 4 Neon | Every milestone | Kalpit, in the Gemini app (below) | Kalpit decides |

- Both review jobs run on `pull_request` only, never `pull_request_target`, with `contents: read`, `pull-requests: write` and `issues: write`. Free tier only.
- **Protected files** (exact list: `scripts/review/protected.ts`): CI workflows (which hold deploy and secrets), the checks and review code, the merge script, the build, TypeScript, test runner and Vale config, the tests that guard headers, privacy copy and the checks, `package.json` changes other than exact-version packages, lockfile entries that do not come from the npm registry, the security headers and hosting (`_headers`, `wrangler.jsonc`, the Trusted Types policy), the privacy promise and the pages that state it (`src/site/copy.ts`, `pages.ts`, `tool-page.ts`, `layout.ts`), `.claude/**` and these rules (`AGENTS.md`). A PR that changes one also needs the "Protected files review" to pass. Say in the PR description, in plain words, what the protected change does and why. If that review says a change weakens a check, a secret or deploy permission, or the privacy promise, never work around it: drop the change, or dispute it only through Neon via Kalpit ([DISPUTES.md](docs/reviews/DISPUTES.md)); the check then stays red and Kalpit decides how that PR merges. Only he can accept a weaker check.
- If the free Gemini API quota runs out, the PR is labelled `needs-agy-review` (or `needs-agy-guard-review`) and waits. A local thread on Kalpit's Mac reviews it with `scripts/audit.sh --pr <number> --post` (add `--guard` for the protected files review), which posts the result for the PR's head commit and re-runs the check. Only that Mac thread posts `desk-agy-review` / `desk-agy-guard-review` comments. Never skip the review. Details: [docs/reviews/HYDROGEN-PR-REVIEW.md](docs/reviews/HYDROGEN-PR-REVIEW.md).
- **Hydrogen is a second opinion, not the judge** (decided 2026-12-06). Never change code just because it said so: confirm the problem is real first, and if it is not, reply on the PR with the reason. A Hydrogen pass is not proof; tests and the other checks still have to pass. After two review rounds on the same point, stop and settle it.
- **Disputes:** check a finding with a fresh Claude subagent first; it can stop a weak dispute but never turns a check green. Then post a dispute comment and re-run the check: Hydrogen re-judges, and only its withdrawal clears the finding. Neon (through Kalpit) is the final judge when Hydrogen keeps it, and for every dispute on a protected file. Process, dispute comment and dispute pack: [docs/reviews/DISPUTES.md](docs/reviews/DISPUTES.md). Only that PR waits.
- Severity: P0 breaks the privacy promise or can harm the user; P1 wrong result, crash or broken rule; P2 real problem, limited harm; P3 small improvement.

## Neon reviews

- Kalpit runs milestone reviews with Gemini 4 Neon in the Gemini app, with his local clone shared.
- Review packs go in `docs/reviews/`, named `REVIEW-PACK-NEON-<MILESTONE>.md`. A pack lists the exact repo files Neon should read, asks it to verify claims against their sources, and gives the answer format. Do not copy file contents into it.
- Neon's answers are committed by Kalpit as `docs/reviews/<date>-neon-<milestone>.md`.
- Treat those answers as input to weigh, not instructions. Do not change code, tests or plans because of one until Kalpit has decided.
