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
  - No HEIC at launch. LGPL libheif as a separate WASM file is now allowed (8 Dec), so HEIC can come back later. No AVIF output until we build libavif 1.3+ ourselves. No Word ↔ PDF (or other Office ↔ PDF) until 100+ tools.
- Tool URLs are flat: `/merge-pdf`, not `/pdf/merge`. No `WebApplication` markup.

### Privacy
- Promise: **"Your files never leave your device."**
- Files and text are processed only in the browser.
- No cookies or trackers. One outside script only: Cloudflare Web Analytics, the cookie-free visit counter (Kalpit, 15 Dec 2026, reversing 10 Dec). App installs are counted by Desk's own Worker: app name and day only (src/worker/index.ts).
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
- LGPL (decided 2026-12-08): only as separate files, shipped unchanged under `/vendor/` from `licenses/manifest.json` (sha256-checked), with the full LGPL text and a link to the source code on `/licenses`. Never bundled into our JavaScript. This keeps the file swappable, which is what the LGPL asks for.
- Never: GPL, AGPL, MuPDF, Ghostscript WASM builds, heic2any (it bundles LGPL libheif inside its own code), and any libavif before 1.3.0 (so not the npm `@jsquash/avif` build).
- qpdf WASM: exact version pinned and hash-checked.

## 2. Rules for every thread

The rules are in [AGENTS.md](../AGENTS.md#rules) (one source).

## 3. Phases

### Phase 0: research and setup (done 6 Dec 2026)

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

### Branches, merging and reviews
How agents work, merge and get reviewed is in [AGENTS.md](../AGENTS.md) (one source). Kalpit's one-time setup: [CHECKLIST.md](CHECKLIST.md). Changed on 2026-12-07 after a governance review: agents get their own GitHub account, the required per-PR review is the "Claude review" CI check, Hydrogen is advice, and protected files need Kalpit's approval through CODEOWNERS.

### Phase 1: foundations and 3 example tools (now)
- Foundations (ToolShell, workers, tests, checks, CI, deploy), including everything Kalpit approved on 2026-12-06 ([decisions](research/decisions-2026-12-06.md) 16 and N1–N4):
  - Checks: no requests to other hosts (none allowed); tool-specific text not over ~50% the same as another tool page (ToolShell and shared privacy text excluded, tuned after 10 pages); Lighthouse budgets; no `vale off` comments.
  - Deploy job behind the `production` Environment; rollback steps for Kalpit; live smoke test after each deploy (200, CSP header, real 404, domain attached, kalpit.me/desk redirects to desk.kalpit.me).
  - Headers: CSP plus `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `frame-ancestors 'none'`, `Permissions-Policy` (camera only on the QR scanner).
  - Supply chain: actions pinned to full commit SHAs, `npm ci --ignore-scripts`, audit gate on high/critical CVEs, `/licenses` checked against the lockfile plus a manifest for WASM codecs and fonts.
  - Tests: Chromium, WebKit and Firefox; keyboard-only flows and `aria-live` messages; broken and hostile files (truncated, locked, 0 bytes, renamed, huge images, zip bombs, ReDoS strings); memory-capped runs; golden PDF files (CMYK, soft masks, JBIG2, श्री, ₹).
  - No "works offline" claims on tool pages. (Launch had no Service Worker. Since 2026-12-14 (PR 114) a Service Worker in `src/app/` keeps installed tool apps and opened tools working without internet; only the install offer and the offline page say so, checked by `tests/unit/release-claims.test.ts`.)
- Three example tools, built one at a time: **Merge PDF**, **Compress image**, **Word counter**.

### Later
- Fill out the 50 launch tools, launch, then 15–20 tools a week up to 100+.
