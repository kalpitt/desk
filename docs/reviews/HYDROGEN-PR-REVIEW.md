# Per-PR review: Gemini 4 Hydrogen

Spec for the CI review job. The job itself is built in Phase 1 (CI changes wait for Kalpit).

## How it runs

- Trigger: `pull_request` into `develop` (never `pull_request_target`). Read-only `GITHUB_TOKEN`.
- Calls the Gemini API directly (not Gemini CLI) with model `gemini-4-hydrogen`, the secret `GEMINI_API_KEY`, `response_format` JSON and the schema in [findings-schema.json](findings-schema.json).
- Sends only the diff and the files it touches, plus `AGENTS.md`. Never secrets or personal data (free-tier prompts may be read by Google reviewers).
- Uses the same severity scale as the deep audit (below).

## When it blocks

- The check fails only on a **P0 or P1 finding with file and line evidence** that points at a real line in the diff.
- P2 and P3 findings are posted as a comment and do not block.
- A finding without evidence, or pointing at a line that does not exist, is ignored and logged.

## When it cannot run

- If the API fails, times out or the free quota is used up, the check **fails with "review not run"**. The PR waits. It never merges unreviewed.
- The job adds the label `needs-agy-review`. A local thread on Kalpit's Mac picks up labelled PRs and reviews them with `scripts/audit.sh --pr <number>` (same prompt rules, same schema). The thread posts the result on the PR. Phase 1 decides how that result clears the check.

## Open gaps (Neon review, 6 Dec 2026)

Not fixed yet; they wait for Kalpit's answers to N2 and N3 in [CHECKLIST.md](../CHECKLIST.md).

- A read-only `GITHUB_TOKEN` cannot add the `needs-agy-review` label or post comments. The job needs `pull-requests: write` and `issues: write`.
- If the quota runs out, nothing above can turn the failed required check green, so the PR is stuck.

## Severity scale

| Level | Meaning | Example |
| --- | --- | --- |
| P0 | Breaks the privacy promise, leaks data, or can harm the user's device or files | A request to another host; a file sent anywhere |
| P1 | Wrong result, crash, or a broken rule | Output bigger than input and not caught; a test that cannot fail; a weakened check |
| P2 | Real problem with limited harm | Missing Cancel on a slow step; unclear error text |
| P3 | Small improvement | Naming, duplication |
