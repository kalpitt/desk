# Per-PR review: Gemini 4 Hydrogen

Spec for the CI review jobs "Hydrogen review" and "Protected files review": `.github/workflows/review.yml`, code in `scripts/review/hydrogen.ts`.

## How it runs

- Trigger: `pull_request` into `develop` (never `pull_request_target`). `GITHUB_TOKEN` permissions: `contents: read`, `pull-requests: write`, `issues: write` (needed for the label and comments; decided 2026-12-06, N3).
- Free AI Studio tier only, no paid tier (decided 2026-12-06, N2).
- Calls the Gemini API directly (not Gemini CLI) with model `gemini-4-hydrogen`, the secret `GEMINI_API_KEY`, and `response_format` = `{"type": "text", "mime_type": "application/json", "schema": ...}` with the schema in [findings-schema.json](findings-schema.json) (Interactions API).
- Sends a compact diff plus the code rules from `AGENTS.md`. Never secrets or personal data (free-tier prompts may be read by Google reviewers). To make the free quota last (changed 2026-12-06, about half the size before):
  - Code and config come with the whole enclosing function or block around each change (`git diff --function-context`), Markdown with 3 lines of context. Whole files are no longer sent.
  - Every diff line carries its line number (`+ 13:` added, `  13:` unchanged, `- old 9:` removed), so findings can still cite exact lines.
  - `package-lock.json` is sent as a list of package changes; binary files by name only.
  - `AGENTS.md` without the "Kalpit's role" and "Neon reviews" sections.
  - Sizes on the foundation PRs (old → new): PR 12 about 109k → 47k tokens, PR 13 69k → 31k, PR 14 63k → 36k. A typical tool PR sends new files once instead of twice.
  - The protected files review gets each protected file whole and numbered (`--unified=100000`), so it still sees a workflow's `on:` and `permissions:` when one step changes; the removed lines are in the same numbered diff. A protected change it cannot cite (binary, file mode, or a lockfile with packages from outside the npm registry) counts as not run and waits for agy.
  - The lockfile list shows each package's licence and whether it has an install script. It is never cut: more than 300 package changes counts as not run. Findings about a package cite the package.json line that adds it (the list has no line numbers).
- Uses the same severity scale as the deep audit (below).

## When it blocks

Hydrogen is a second opinion, not the judge: see [DISPUTES.md](DISPUTES.md) for checking findings before fixing them and for settling a blocking finding that an agent disagrees with (Hydrogen re-judges the dispute and only its withdrawal clears a finding; Neon is the final judge, and the only one for protected files).

- The check fails only on a **P0 or P1 finding with file and line evidence** that points at a real line in the diff.
- P2 and P3 findings are posted as a comment and do not block.
- A finding without evidence, or pointing at a line that does not exist, is ignored and logged.

## When it cannot run

- If there is no key (fork PRs never get one), the API fails or times out, or the free quota is used up (HTTP 429), the job looks for an **agy review of this exact head commit** (below). If there is none, the check **fails with "review not run"**, the job adds the label `needs-agy-review` (protected files review: `needs-agy-guard-review`) and posts a comment. The PR waits. It never merges unreviewed.
- The error body from the API is never printed, because it can echo the request.

## How an agy review clears the check (designed in Phase 1)

1. A local thread on Kalpit's Mac picks up PRs labelled `needs-agy-review` and runs `scripts/audit.sh --pr <number> --post` (for `needs-agy-guard-review`: add `--guard`).
2. The script reviews the PR diff with Hydrogen through agy (prompt and schema read from `origin/develop`, never the checked-out branch), then posts a PR comment that starts with `<!-- desk-agy-review sha=<head commit> -->` (guard: `desk-agy-guard-review`) and holds the findings as a JSON block.
3. It re-runs only that review's own job for the commit (`gh run rerun --job`), so the other review's job is not re-run before its own agy comment exists. agy's model slug is `gemini-4-hydrogen-high` (the API's is `gemini-4-hydrogen`).
4. On the re-run the API usually still fails, so the job reads the agy comment. It accepts the comment only if it was posted by `kalpitt` (the Mac thread's account), names **this exact head commit**, and matches the schema. Every finding is checked against the diff exactly like an API review: P0/P1 with evidence on a real changed line blocks. A P0/P1 about a changed file that has no line to cite (a file mode change, a binary file) blocks too, so agy can block such a change.
5. Any new push changes the head commit, so the old agy review no longer counts and the PR needs a fresh review.

Why this design: the check keeps one name and one meaning (this commit was reviewed and is clean), it needs no extra secret, and nothing can turn it green without a review of the exact code. Limit: agents use Kalpit's account, so an agent could post such a comment. AGENTS.md forbids it; this catches mistakes, not a determined agent.

## Protected files review (replaces the `kalpit-ok` label, decided 2026-12-06)

Kalpit is the product owner, not a code reviewer, so he is not a step in any single PR. A PR that changes a protected file gets a **second, separate AI review** instead.

- Required check **"Protected files review"**: the second job in `.github/workflows/review.yml` (`scripts/review/hydrogen.ts` with `REVIEW_MODE=guard`).
- Protected files (`scripts/review/protected.ts`): CI workflows (`.github/workflows/**`, `.github/actions/**`, which also hold deploy and secrets), the checks and review code (`scripts/checks/**`, `scripts/review/**`, `scripts/audit.sh`, `scripts/audit-render.jq`, the build `scripts/build.ts`/`tools.ts`, `tsconfig.json`, Vale and test runner config, the review schema and prompt, `.claude/**`), the tests that guard them (`tests/e2e/headers.spec.ts`, the copy, review, checks and ignore-marker unit tests, `tests/fixtures/`), `AGENTS.md`, the security headers and hosting (`_headers`, `wrangler.json`/`jsonc`/`toml`, `src/shell/trusted.ts`) and the privacy promise and the pages that state it (`src/site/copy.ts`, `pages.ts`, `tool-page.ts`, `layout.ts`). `package.json` counts unless only `dependencies`/`devDependencies` change, each to a plain exact version (its scripts are what CI runs, and `npm:`, `file:`, git or URL specs could swap a check tool for a stub). `package-lock.json` counts unless every package comes from `registry.npmjs.org` under its own name with an sha512 hash. The diff is read with `--no-renames`, so moving a protected file counts. PR templates do not count.
- If none are touched, the check passes at once.
- If any are touched, a separate Hydrogen call with [GUARD-PROMPT.md](GUARD-PROMPT.md) answers only: does this weaken a check, a secret or deploy permission, or the privacy promise? It sees the diff, the whole files after the PR and the protected files before it. Findings may cite **removed** lines (old line number), because taking a check out is the main risk. Blocks on a verified P0/P1.
- No key, API failure or quota out: the PR is labelled `needs-agy-guard-review` and waits for `scripts/audit.sh --pr <n> --post --guard` on Kalpit's Mac (comment marker `<!-- desk-agy-guard-review sha=<head> -->`). Never merges unreviewed.
- When both reviews and all checks pass, the agent merges with `scripts/merge-into-develop.sh`. It refuses anything whose base is not `develop`, requires the Claude subagent verdict comment for the head commit, and merges only the exact head commit the checks ran on.
- **PRs that change `.github/workflows/**`** are the exception: GitHub runs a PR's own workflow files, so such a PR could rewrite the checks that judge it. The merge script refuses them and Kalpit merges them himself after reading the plain summary. These are rare (CI changes only).
- If the review says a change weakens something, the agent drops the change or asks Kalpit. Only Kalpit can accept a weaker check.
- The hard gate before anything goes live stays the checkpoint: deep audit plus Kalpit's merge of `develop` → `main`, then his deploy approval.

## Hardening and known limits

- Both review jobs run their scripts, prompts, schema and `AGENTS.md` **from the base branch** wherever those exist there, so a PR cannot weaken a review by editing `scripts/review/**` or the prompts.
- Findings are checked against a diff parsed by hunk line counts, with Unicode paths unquoted. Deleted, renamed and binary files still count as changes, so a deletion-only PR is reviewed too. Renames are listed under both paths, so moving a protected file counts.
- If the diff or the changed files are too big for one review, the review counts as **not run** (the PR waits for agy or a split). It never passes on part of a PR.
- **Limit:** GitHub runs `pull_request` workflows from the PR's own copy of `.github/workflows/`, so a PR that edits a workflow could change what the checks do. That is why the merge script never merges a PR that changes `.github/workflows/**`: Kalpit merges those. Required checks must also come from GitHub Actions (`app.slug`), so another app cannot post a look-alike check. A stronger fix is a guard job on `pull_request_target` (it would only read the file list, never run PR code; the workflow comes from `main`). Decision for Kalpit at the Phase 1 checkpoint, since AGENTS.md says "never `pull_request_target`".
- The first PR that adds guard mode (PR 14) is reviewed by the base branch's older script, which does not know guard mode yet, so its "Protected files review" is a second full review. It also changes workflows, so Kalpit merges it himself.
- `git diff` runs with `--text --no-ext-diff --no-textconv --no-renames`, and `.gitattributes` is protected, so a change cannot be hidden as "binary" or as a bare rename. A protected change with no line to cite (for example a file mode change) counts as not run and waits for agy.
- The merge script runs only if it matches the copy on `origin/develop`, so a branch cannot loosen it. The verdict comment counts only from the agents' account, because the repo is public.

## Severity scale

| Level | Meaning | Example |
| --- | --- | --- |
| P0 | Breaks the privacy promise, leaks data, or can harm the user's device or files | A request to another host; a file sent anywhere |
| P1 | Wrong result, crash, or a broken rule | Output bigger than input and not caught; a test that cannot fail; a weakened check |
| P2 | Real problem with limited harm | Missing Cancel on a slow step; unclear error text |
| P3 | Small improvement | Naming, duplication |
