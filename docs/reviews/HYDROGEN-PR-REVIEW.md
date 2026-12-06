# Per-PR review: Gemini 4 Hydrogen

Spec for the CI review job. The job itself is built in Phase 1 (CI changes wait for Kalpit).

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

- If the API fails, times out or the free quota is used up, the check **fails with "review not run"**. The PR waits. It never merges unreviewed.
- The job adds the label `needs-agy-review`. A local thread on Kalpit's Mac picks up labelled PRs and reviews them with `scripts/audit.sh --pr <number>` (same prompt rules, same schema). The thread posts the result on the PR. Phase 1 decides how that result clears the check.

## Left for Phase 1 to design

- How a finished agy review clears the failed required check. Options: a scheduled re-run of the Hydrogen job once the free quota resets, or the Mac thread posting a commit status under the check's name. Either way the PR never merges unreviewed.
- How Kalpit clears a P1 raised only because a PR touches `.github/**`, `_headers`, `wrangler.jsonc`, `package.json` or `AGENTS.md` (he cannot approve PRs opened under his own account).

## Severity scale

| Level | Meaning | Example |
| --- | --- | --- |
| P0 | Breaks the privacy promise, leaks data, or can harm the user's device or files | A request to another host; a file sent anywhere |
| P1 | Wrong result, crash, or a broken rule | Output bigger than input and not caught; a test that cannot fail; a weakened check |
| P2 | Real problem with limited harm | Missing Cancel on a slow step; unclear error text |
| P3 | Small improvement | Naming, duplication |
