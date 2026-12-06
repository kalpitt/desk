# Per-PR review: Gemini 4 Hydrogen

Spec for the CI review job: `.github/workflows/review.yml`, code in `scripts/review/hydrogen.ts`.

## How it runs

- Trigger: `pull_request` into `develop` (never `pull_request_target`). `GITHUB_TOKEN` permissions: `contents: read`, `pull-requests: write`, `issues: write` (needed for the label and comments; decided 2026-12-06, N3).
- Free AI Studio tier only, no paid tier (decided 2026-12-06, N2).
- Calls the Gemini API directly (not Gemini CLI) with model `gemini-4-hydrogen`, the secret `GEMINI_API_KEY`, and `response_format` = `{"type": "text", "mime_type": "application/json", "schema": ...}` with the schema in [findings-schema.json](findings-schema.json) (Interactions API).
- Sends only the diff and the files it touches, plus `AGENTS.md`. Never secrets or personal data (free-tier prompts may be read by Google reviewers).
- Uses the same severity scale as the deep audit (below).

## When it blocks

- The check fails only on a **P0 or P1 finding with file and line evidence** that points at a real line in the diff.
- P2 and P3 findings are posted as a comment and do not block.
- A finding without evidence, or pointing at a line that does not exist, is ignored and logged.

## When it cannot run

- If there is no key (fork PRs never get one), the API fails or times out, or the free quota is used up (HTTP 429), the job looks for an **agy review of this exact head commit** (below). If there is none, the check **fails with "review not run"**, the job adds the label `needs-agy-review` and posts a comment. The PR waits. It never merges unreviewed.
- The error body from the API is never printed, because it can echo the request.

## How an agy review clears the check (designed in Phase 1)

1. A local thread on Kalpit's Mac picks up PRs labelled `needs-agy-review` and runs `scripts/audit.sh --pr <number> --post`.
2. The script reviews the PR diff with Hydrogen through agy (same prompt rules, same schema), then posts a PR comment that starts with `<!-- desk-agy-review sha=<head commit> -->` and holds the findings as a JSON block.
3. It re-runs the failed "Hydrogen review" job for that commit (`gh run rerun --failed`).
4. On the re-run the API usually still fails, so the job reads the agy comment. It accepts the comment only if it was posted by `kalpitt` (the Mac thread's account), names **this exact head commit**, and matches the schema. Every finding is checked against the diff exactly like an API review: P0/P1 with evidence on a real added line blocks.
5. Any new push changes the head commit, so the old agy review no longer counts and the PR needs a fresh review.

Why this design: the check keeps one name and one meaning (this commit was reviewed and is clean), it needs no extra secret, and nothing can turn it green without a review of the exact code. Limit: agents use Kalpit's account, so an agent could post such a comment. AGENTS.md forbids it; this catches mistakes, not a determined agent.

## How Kalpit lets through a PR that touches protected files (designed in Phase 1)

- A separate required check, **"Kalpit OK for protected files"** (`.github/workflows/kalpit-ok.yml`), lists the files the PR changes. The protected list is in `scripts/review/protected.ts`, kept to what really needs Kalpit (decided 2026-12-06): CI workflows (`.github/workflows/**`, `.github/actions/**`, which also hold deploy and secrets), the checks and review code (`scripts/checks/**`, `scripts/review/**`, `scripts/audit.sh`, `scripts/audit-render.jq`, the build `scripts/build.ts`/`tools.ts`, `tsconfig.json`, Vale and test runner config, the review schema and prompt, `.claude/**`), the tests that guard them (`tests/e2e/headers.spec.ts`, the copy, review, checks and ignore-marker unit tests, `tests/fixtures/`), `AGENTS.md`, the security headers and hosting (`_headers`, `wrangler.json`/`jsonc`/`toml`, `src/shell/trusted.ts`) and the privacy promise and the pages that state it (`src/site/copy.ts`, `pages.ts`, `tool-page.ts`, `layout.ts`). `package.json` counts unless only `dependencies`/`devDependencies` change, each to a plain exact version (its scripts are what CI runs, and `npm:`, `file:`, git or URL specs could swap a check tool for a stub). `package-lock.json` counts unless every package comes from `registry.npmjs.org` under its own name with an sha512 hash. The diff is read with `--no-renames`, so moving a protected file counts. PR templates do not count.
- If none are touched, the check passes at once.
- If any are touched, it stays red until **Kalpit adds the label `kalpit-ok`** to the PR. Adding the label re-runs the check.
- Every new push, reopen or open removes the label, so the OK always covers exactly the commits Kalpit looked at. Only adding or removing a label can turn the check green, and only when the last `kalpit-ok` label was added by `kalpitt`. Runs are queued one at a time per PR, so a label run cannot overtake a later push. If the label cannot be removed (for example on a fork), the check fails.
- Kalpit does not need to read code: the PR description says in plain words what the protected change does and why, and the Hydrogen and Claude reviews cover the code.
- Agents must never add `kalpit-ok`. `.claude/settings.json` denies the commands for it. Same limit as above: GitHub cannot tell an agent from Kalpit.

## Hardening and known limits

- The Hydrogen job and the Kalpit OK job run their scripts, prompt, schema and `AGENTS.md` **from the base branch** once those exist there, so a PR cannot weaken the review or the gate by editing `scripts/review/**`.
- Findings are checked against a diff parsed by hunk line counts, with Unicode paths unquoted. Deleted, renamed and binary files still count as changes, so a deletion-only PR is reviewed too.
- If the diff or the changed files are too big for one review, the review counts as **not run** (the PR waits for agy or a split). It never passes on part of a PR.
- **Limit:** GitHub runs `pull_request` workflows from the PR's own copy of `.github/workflows/`. A PR that edits `kalpit-ok.yml` or `review.yml` itself could make those checks pass. Such a PR changes protected files, so the reviews flag it, but the gate cannot stop it alone. The fix is to run the Kalpit OK gate on `pull_request_target` (it never runs PR code, only reads the file list and labels). That trigger always uses the workflow from `main`, so it only works after the Phase 1 checkpoint lands this on `main`. It is a decision for Kalpit at that checkpoint, because AGENTS.md says "never `pull_request_target`" (written for the Hydrogen job, which does run PR code).

## Severity scale

| Level | Meaning | Example |
| --- | --- | --- |
| P0 | Breaks the privacy promise, leaks data, or can harm the user's device or files | A request to another host; a file sent anywhere |
| P1 | Wrong result, crash, or a broken rule | Output bigger than input and not caught; a test that cannot fail; a weakened check |
| P2 | Real problem with limited harm | Missing Cancel on a slow step; unclear error text |
| P3 | Small improvement | Naming, duplication |
