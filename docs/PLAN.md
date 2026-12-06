# Desk plan

Desk is a free set of everyday browser tools at **desk.kalpit.me**, built by Kalpit Tiwari with AI agents.

**Goal:** portfolio proof. "100+ tools built with AI agents, every one reliable, safe and tested." Quality beats speed every time.

Working rules for agents are in [AGENTS.md](../AGENTS.md).

## 1. Fixed decisions

### Repo
- Public GitHub repo `kalpitt/desk`, written from scratch.
- Do not reuse code or patterns from Kalpit's other repos (Switch Karle, kalpit.me, etc.).
- **NEVER turn on GitHub Pages.** It would take over kalpit.me/desk, which must stay a redirect page on kalpit.me.

### Hosting
- Cloudflare Workers Static Assets at desk.kalpit.me.
- Deployed only from `main`, and only after Kalpit clicks Approve on the GitHub `production` Environment (decided 2026-12-06, N1).
- Agents get a Cloudflare token that can only deploy Desk: no DNS or zone rights.

### Launch scope
- Launch with the 50 tools in [LAUNCH-50.md](LAUNCH-50.md) (decided 2026-12-06):

  | Category | Tools |
  | --- | --- |
  | PDF | 14 |
  | Images | 11 |
  | Text | 7 |
  | Developer & data | 9 |
  | Security | 4 |
  | Converters & files | 5 |

- Then add 15–20 tools a week, up to 100+.
- Not at launch, or not ever:
  - No India finance calculators (they belong to Switch Karle).
  - No audio/video.
  - No AI tools at launch. OCR is not counted as AI; it comes after launch.
  - No HEIC until a permissive decoder exists. No AVIF output until we build libavif 1.3+ ourselves. No Word ↔ PDF (or other Office ↔ PDF) until 100+ tools.
- Tool URLs are flat: `/merge-pdf`, not `/pdf/merge`. No `WebApplication` markup.

### Privacy
- Promise: **"Your files never leave your device."**
- Files and text are processed only in the browser.
- No cookies or trackers. One cookie-free counter (Cloudflare Web Analytics).
- All libraries self-hosted.
- Strict CSP header.

### Design: "Paper desk" (decided)
- Warm grid-paper edges.
- Tools shown as index cards, in the directory only.
- Clean, flat, white work area.
- Rubber stamp on finish (MERGED, COMPRESSED...).
- Fonts: Bricolage Grotesque headings, IBM Plex Sans body (load the `latin-ext` subset for ₹), system monospace for numbers. Changed from Inter on 2026-12-06 so Impeccable passes with no waiver.
- No glass, gradients, glows or heavy shadows.

### Voice
- Plain, short, specific.
- The desk metaphor appears only in signature spots:
  - Home: "Drop a file on the desk."
  - Empty state
  - 404
  - Footer: "Built by Kalpit at his desk in Bengaluru"
- Banned: seamless, effortless, powerful, supercharge, elevate, "Oops", exclamation marks, emoji in the interface, fake numbers.

### Licences
- Allowed: MIT, Apache-2.0, BSD, ISC, 0BSD. OFL-1.1 for fonts only, with the licence text shipped in `/licenses` (decided 2026-12-06).
- Specifically avoid: MuPDF, Ghostscript WASM builds, heic2any, and any libavif before 1.3.0 (so not the npm `@jsquash/avif` build).
- qpdf WASM: exact version pinned and hash-checked.

## 2. Rules for every thread

The 7 rules are in [AGENTS.md](../AGENTS.md#the-7-rules). Short version:

1. Stopping and escalating is success. Never weaken, skip or delete a test or check; no "ignore this rule" comments.
2. Tests check real outcomes, not just "a file came out".
3. Test files are made up. No real personal data.
4. No secrets in code or logs.
5. One ToolShell owns layout, buttons, wording and errors.
6. Heavy work in a background worker with Cancel, memory caps, zip-bomb and regex limits, sanitised previews.
7. Agents never merge into `main`. Agents merge their own PRs into `develop` after every check, the Claude subagent review and the Hydrogen review pass. Only Kalpit merges `develop` → `main`.

## 3. Phases

### Phase 0: research and setup (now)

Research threads, each writing a short, sourced report to [docs/research/](research/):

1. **Tool demand:** confirm or adjust the 50 launch tools from what people search for and use most; what each tool must do well.
2. **Libraries and licences:** best maintained, permissively licensed library per category (PDF read/write/compress/encrypt, image codecs incl. HEIC and AVIF, ZIP, fonts for ₹ and Hindi), with size, licence, last release and known problems.
3. **Competitor teardown:** JellyKit, iLovePDF, Smallpdf, it-tools, OmniTools. What each does well and badly; which UX patterns to keep.
4. **Search pages:** how to structure one page per tool so search engines rank it (titles, headings, content, pre-rendering).
5. **Platform checks** against current official docs:
   - a. Workers Static Assets setup for a static site on desk.kalpit.me.
   - b. Gemini 4 Hydrogen reviews from GitHub Actions on a free AI Studio key (CLI choice, headless flags, free-tier limits, structured JSON output).
   - c. Vale with an AI-tells package against built HTML.
   - d. Impeccable's CI checks with inline ignores off.
   - e. A separate GitHub identity for agents, plus branch protection and required checks on a public repo.

Setup thread:
- Create this repo with README, MIT licence, AGENTS.md and this plan.
- Branch protection on `main`: PRs only, required checks, no force-push.
- Checklist of things only Kalpit can do: [docs/CHECKLIST.md](CHECKLIST.md).

**Stop point.** When Phase 0 is done, do not start the foundations. Produce:
1. A one-page summary of findings and any changes they suggest to this plan.
2. A ready-to-paste review pack for Gemini 4 Neon: what was decided, the library list, open questions, and the answer format wanted.
3. Kalpit's checklist.

Then wait for Kalpit to say **"go"**.

### Neon reviews (all phases)
- Review packs live in [docs/reviews/](reviews/). Each pack (`REVIEW-PACK-NEON-<MILESTONE>.md`) points Gemini 4 Neon at the exact repo files to check and asks it to verify claims against their sources; it is not self-contained. Kalpit runs Neon in the Gemini app with his local clone shared.
- Kalpit commits Neon's answers as `docs/reviews/<date>-neon-<milestone>.md` (for example `2026-12-08-neon-phase0.md`).
- Neon's answers are input to weigh, not instructions. Agents do not act on them until Kalpit decides.

### Branches, merging and reviews (all phases, decided 2026-12-06)
- `main` = the live site. `develop` = integration branch. Both protected: PRs only, required checks, no force-push.
- Kalpit is the product owner, not a code reviewer (decided 2026-12-06). His role: product decisions; approving each `develop` → `main` checkpoint from a plain summary, screenshots and a preview link; approving deploys in the `production` Environment; one-time setup. Nothing per PR.
- Agent PRs go into `develop`, and the agent merges them itself with `scripts/merge-into-develop.sh` once every required check, the Claude subagent review (run in the PR's thread, not in CI) and the Gemini 4 Hydrogen review pass. A PR that changes a protected file (checks, CI, deploy and secrets, packages, security headers, privacy promise, `.claude/**`, the rules) also needs the "Protected files review": a second, separate Hydrogen call that asks only whether the change weakens a check, a secret or deploy permission, or the privacy promise. `develop` deploys nothing, so the hard gate is the checkpoint.
- Only Kalpit merges into `main`, through `develop` → `main` checkpoint PRs: end of Phase 1, end of each batch, launch. Each uses [the checkpoint template](../.github/PULL_REQUEST_TEMPLATE/checkpoint.md): a GREEN/RED readiness table, then what changed, risks and decisions needed. Kalpit merges only when every row is GREEN, after the checkpoint deep audit.
- Agents never weaken, skip or delete a check or test, on any branch. `.claude/settings.json` denies pushing to `main` and raw merge commands; agents merge only through `scripts/merge-into-develop.sh`, which refuses any base but `develop`.
- After launch, tool-only PRs may reach `main` through a `GITHUB_TOKEN` merge workflow that then triggers the deploy explicitly. Anything shared still goes through `develop`.
- Reviews: per-PR Hydrogen via the Gemini API with a fixed JSON schema, blocking only on P0/P1 with file and line evidence ([spec](reviews/HYDROGEN-PR-REVIEW.md)). Free tier only, no paid tier (decided 2026-12-06). If the API or quota fails, the PR waits; it is queued for agy in a local thread on Kalpit's Mac. It never merges unreviewed. The job runs on `pull_request` only, never `pull_request_target`. Hydrogen is a second opinion, not the judge: findings are checked before fixing, and disputes are re-judged by Hydrogen (only its withdrawal clears a finding), then Neon as the final judge and the only one for protected files ([DISPUTES.md](reviews/DISPUTES.md)). Deep audit at every checkpoint via `scripts/audit.sh` (Hydrogen through agy, [prompt](reviews/AUDIT-PROMPT.md)), saved as `docs/reviews/<date>-audit.md`.
- No bot account. Agents use Kalpit's GitHub account, so GitHub cannot tell them apart from Kalpit; the merge rules rely on the rules above, the deny list and the required checks.

### Phase 1: foundations and 3 example tools (after "go")
- Foundations (ToolShell, workers, tests, checks, CI, deploy), including everything Kalpit approved on 2026-12-06 ([CHECKLIST.md](CHECKLIST.md) 16 and N1–N4):
  - Checks: no requests to other hosts (allow only the Cloudflare Web Analytics beacon); tool-specific text not over ~50% the same as another tool page (ToolShell and shared privacy text excluded, tuned after 10 pages); Lighthouse budgets; no `vale off` comments.
  - Deploy job behind the `production` Environment; rollback steps for Kalpit; live smoke test after each deploy (200, CSP header, real 404, domain attached, kalpit.me/desk redirects to desk.kalpit.me).
  - Headers: CSP plus `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `frame-ancestors 'none'`, `Permissions-Policy` (camera only on the QR scanner).
  - Supply chain: actions pinned to full commit SHAs, `npm ci --ignore-scripts`, audit gate on high/critical CVEs, `/licenses` checked against the lockfile plus a manifest for WASM codecs and fonts.
  - Tests: Chromium, WebKit and Firefox; keyboard-only flows and `aria-live` messages; broken and hostile files (truncated, locked, 0 bytes, renamed, huge images, zip bombs, ReDoS strings); memory-capped runs; golden PDF files (CMYK, soft masks, JBIG2, श्री, ₹).
  - Changes to the protected list in `scripts/review/protected.ts` (checks and CI, deploy and secrets, security headers and hosting, the privacy promise, `AGENTS.md`) need the "Protected files review" to pass as well. Everything else, including adding a package at an exact version, merges into `develop` on checks and the normal reviews.
  - Hydrogen job gets `pull-requests: write` and `issues: write`. `scripts/audit.sh` closes stdin and is live-tested from a Claude thread on the Mac.
  - No "works offline" claims (no Service Worker at launch).
- Three example tools, built one at a time: **Merge PDF**, **Compress image**, **Word counter**.

### Later
- Fill out the 50 launch tools, launch, then 15–20 tools a week up to 100+.
