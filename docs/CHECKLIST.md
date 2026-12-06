# Kalpit's checklist

Things only Kalpit can do. Agents must not do these, and must never see the secret values.
Updated 6 Dec 2026: no bot account; `develop` + checkpoint merge model; deep audits on your Mac. Background: [research/SUMMARY.md](research/SUMMARY.md).

Order: merge the two open PRs, then GitHub, then your Mac, then Cloudflare. The Neon review is done and all decisions are made. Phase 1 waits for the setup steps below and your "go". Phase 1 waits for all three.

## Decisions for Kalpit

**All decided by Kalpit on 6 Dec 2026** (last column). "Rec" was the recommendation. The launch list that follows from 4, 5, 8 and 9 is in [LAUNCH-50.md](LAUNCH-50.md).

| # | Question | Options | Rec | Source | Decided 6 Dec |
| --- | --- | --- | --- | --- | --- |
| 1 | Impeccable flags **Inter** as an overused font, so every page fails CI. *(Updated 6 Dec after Neon: the rule does not need to be turned off.)* | A: keep Inter and allowlist **only Inter** (`impeccable ignores add-value overused-font Inter`, saved in `.impeccable/config.json`); other overused fonts still fail. B: pick another body font with ₹ (IBM Plex Sans passes; Plus Jakarta Sans fails too). | A: the font was a design decision; the waiver covers one font, in reviewed config | platform-checks (d) | **B**: body font IBM Plex Sans (passes Impeccable, has ₹). No waiver. |
| 2 | Allow **OFL-1.1** for fonts only? Inter, Bricolage and Noto Sans Devanagari are all OFL. | Yes / No | Yes, ship the OFL text in `/licenses` | libraries Q1 | **Yes** |
| 3 | Accept **0BSD** (tslib, pulled in by @cantoo/pdf-lib)? It is more permissive than MIT. | Yes, add to allowed list / No | Yes | libraries Q4 | **Yes** |
| 4 | **HEIC to JPG**: no permissive decoder exists. | A: launch with browser decoder + WebCodecs + a plain message on other browsers. B: drop HEIC until a decoder matures. | A | libraries Q2 | **B**: HEIC dropped from the launch 50 |
| 5 | **Own builds** of qpdf and the AVIF encoder? The npm AVIF build uses libavif 1.0.1, which has 2 CVEs fixed in 1.3.0: one **rated 9.1 Critical by NVD** (buffer overflow; MITRE says 4.5 Medium) and one medium. *(Updated 6 Dec after Neon: we had both as medium.)* | A: pin and hash-check now, build from source after launch. B: build both before launch. C: qpdf as A; launch without AVIF encoding until we build libavif 1.3+. | *Updated:* qpdf as A; for AVIF, B or C. Real risk is low inside the WASM sandbox, but a known Critical CVE undercuts "safe" | libraries Q3 | **C**: pin and hash-check qpdf now; no AVIF encoding until we build libavif 1.3+ |
| 6 | Does **OCR** (tesseract.js, Apache-2.0, machine learning but not generative) count as "AI"? | Not AI: add in a weekly batch after launch / Counts as AI: leave out | Not AI, add after launch | tool-demand Q2, libraries Q5 | **Not AI**: add after launch |
| 7 | **Word ↔ PDF** (5M and 3.35M searches/month in India) | A: 1-day feasibility spike after Phase 1, ship only if layouts survive a test set. B: leave out until 100+. | A | tool-demand Q1 | **B**: no Word ↔ PDF until 100+ |
| 8 | Add **Sign PDF** and **Edit PDF (add text and shapes)** to the 50? Protect and Unlock PDF move to Security. | Yes / No | Yes | tool-demand | **Yes**, named "Annotate PDF (add text and shapes)", not Edit PDF. Protect/Unlock move to Security |
| 9 | **Unit converter** in the first weekly batch after launch? | Yes / No | Yes (my call: common, cheap, safe; the report gave no recommendation) | tool-demand Q3 | **Yes**, and Unit converter + Regex tester go in the launch 50, replacing Lorem ipsum and Remove line breaks. Dropping HEIC left 49, so Remove line breaks stays as the 50th (decided 6 Dec, see [LAUNCH-50.md](LAUNCH-50.md)) |
| 10 | **Target size in KB** ("under 50 KB") plus form presets on Compress and Resize image? | Yes / No | Yes | tool-demand | **Yes** |
| 11 | **Merge near-duplicates**: one tool with options counts as one tool (one Case converter, not eleven). | Yes / No | Yes, keeps "100+ tools" honest | competitor-teardown | **Yes** |
| 12 | One quiet line **"Runs on this device"** in ToolShell, next to the drop zone? | Yes / No | Yes | competitor-teardown | **Yes** |
| 13 | **Show each tool's real limits** (file size, page count) in ToolShell, taken from the memory caps? | Yes / No | Yes | competitor-teardown, search-pages | **Yes** |
| 14 | Tool URLs: **flat** (`/merge-pdf`) or **nested** (`/pdf/merge`)? | Flat / Nested | Flat: matches the search phrase, tool can change category without a URL change | search-pages Q1 | **Flat** |
| 15 | Add plain `WebApplication` markup (no ratings, so no rich result)? | Skip / Add | Skip | search-pages Q3 | **Skip** |
| 16 | **New CI checks** (each touches CI, so each needs your yes): a) fail if a built page requests any other host; b) fail if a tool page's text is over ~50% the same as another; c) Lighthouse budgets: performance 95+, SEO 100, accessibility 100, initial JS under ~50 KB; d) fail on `vale off` comments in source. | Yes or no for each letter | Yes to all four | competitor-teardown, search-pages, platform-checks (c) | **Yes** to a, c, d. **b** only for tool-specific text (not ToolShell or shared privacy text), tuned after the first 10 pages |
| 17 | **Gemini Hydrogen reviews**: call the Gemini API directly with a fixed JSON schema, instead of Gemini CLI. | API call / CLI | API call: the CLI cannot force a schema, and a plain call gives the review no tools | platform-checks (b) | **API call** |

Neon disagreed with our recommendation on 1, 4, 5, 7, 8 and 16. Its answer and our check of it: [reviews/2026-12-06-neon-phase0-response.md](reviews/2026-12-06-neon-phase0-response.md).

### New questions from the Neon review (6 Dec)

| # | Question | Options | Rec | Source | Decided 6 Dec |
| --- | --- | --- | --- | --- | --- |
| N1 | **Deploy gate.** Agents use your account, so GitHub cannot stop one merging into `main`. Add a `production` Environment on the deploy job? | A: yes, you as required reviewer, deploys from `main` only, "prevent self-review" off. B: no. C: A, and also bring back a separate agent GitHub account (the only real fix for agents editing CI in their own PRs; dropped on 6 Dec). | A: one click per deploy, free on public repos. Catches mistakes, not a determined agent | response §4 a1–a2 | **A**: `production` Environment, Kalpit as required reviewer |
| N2 | **Hydrogen quota.** When the free quota runs out, the required check fails and nothing can turn it green, so PRs get stuck. | A: paid tier with a monthly project spend cap in AI Studio (about 7 cents per review; Google stops using the prompts). B: stay free; the Mac thread posts a status under the check's name. | A: simplest, and fixes the free-tier data use too | response §4 b2 | **B**: free only, no paid tier. When the quota runs out the PR waits and is queued for agy on the Mac. Never merges unreviewed |
| N3 | **Hydrogen job permissions.** Our spec says read-only token but the job must add a label and post comments. | Give it `pull-requests: write` + `issues: write` (still `pull_request`, never `pull_request_target`) / Drop the label and comments | Give the permissions | response §4 b1 | **Give the permissions** (`pull_request` only, never `pull_request_target`) |
| N4 | **Fixes and checks Neon found missing**: `audit.sh` stdin/hang fix; reviews treat changes to CI, `_headers`, `wrangler.jsonc`, `package.json`, `AGENTS.md` as P1; rollback steps; live smoke test after deploy; extra security headers; keyboard tests; SHA-pinned actions + `npm ci --ignore-scripts` + audit; 3-browser tests; broken-file tests; `/licenses` check; cut the "works offline" line; drop `jose`. | Yes to all / list the ones you want | Yes to all, built in Phase 1 | response §4–5 | **Yes to all**, built in Phase 1 |

## GitHub

- [x] **Create the repo** `kalpitt/desk` (public, empty, no Pages). Done 2026-12-05.
- [x] **Protect `main`** (ruleset "Protect Main", active). Done 2026-12-06.
- [ ] **1. Change two settings on "Protect Main".** Repo → Settings → Rules → Rulesets → Protect Main:
  - Untick **Require linear history**.
  - Under "Require a pull request before merging" → Allowed merge methods: **Merge** only.
  - Why: checkpoint PRs bring `develop` into `main`. A merge commit keeps the two branches in step. Squash or rebase would copy the commits, so every later checkpoint would show old work again and could conflict.
  - Do this **after** merging the Phase 0 PR and the merge-model PR (they can be squashed).
- [ ] **2. Bring `develop` up to date.** After both PRs are merged into `main`, tell a thread to fast-forward `develop` to `main`. `develop` exists already (made from `main` on 2026-12-06).
- [ ] **3. Protect `develop`.** Rulesets → New branch ruleset:
  - Name `Protect develop`, Enforcement **Active**, Bypass list **empty**.
  - Target branches → Add target → Include by pattern → `develop`.
  - Tick: **Restrict deletions**, **Block force pushes**, **Require linear history**.
  - Tick **Require a pull request before merging**: required approvals **0**, "Require conversation resolution". Allowed merge methods: **Squash** only.
  - Leave **Require status checks** off until CI exists (Phase 1).
- [ ] **3b. `production` Environment (decision N1).** Repo → Settings → Environments → New environment → `production`:
  - Tick **Required reviewers** → add yourself (`kalpitt`).
  - Leave **Prevent self-review** unticked (merges show as you, so it would block you).
  - Deployment branches and tags → **Selected branches and tags** → add `main`.
  - The deploy job (Phase 1) uses `environment: production`, so every deploy waits for your Approve click.
- [ ] **4. `GEMINI_API_KEY` secret.** Free tier only (decision N2). Make a free key in Google AI Studio for Desk only. Repo → Settings → Secrets and variables → Actions → New repository secret.
  - Then open aistudio.google.com/rate-limit and note the `gemini-4-hydrogen` limits (Google doesn't publish them).
  - Free-tier prompts may be read by Google reviewers. Reviews send only the diff, never secrets or personal data.
- [ ] **5. Security features (free on public repos).** Repo → Settings → Advanced Security: Dependabot alerts, secret scanning, push protection.
- [ ] **6. Keep GitHub Pages off.** Repo → Settings → Pages should say it is not enabled. Check again after any settings change.
- [ ] **7. Required checks (Phase 1).** In each ruleset: tick **Require status checks to pass**, then **Add checks** and type each name below (they appear once they have run on a PR). Leave "Require branches to be up to date" off.
  - Both `Protect develop` and `Protect Main`: `Build, types and unit tests`, `Browser tests (chromium)`, `Browser tests (firefox)`, `Browser tests (webkit)`, `Browser tests (mobile-chromium)`, `Browser tests (low-memory)`, `Lighthouse, Impeccable and Vale`, `Dependency audit`.
  - `Protect develop` only: `Hydrogen review`, `Protected files review`.
  - `Protect Main` only: `Comes from develop`.
  - The Claude review is a subagent review in each PR thread, not a CI check (decided 6 Dec).
  - If `Kalpit OK for protected files` is already in `Protect develop`, remove it when you add `Protected files review` (that label check is gone from PR 14 on).
- **Nothing to do per PR** (decided 2026-12-06). Agents merge into `develop` themselves once checks and AI reviews pass; PRs that touch checks, deploy, headers, the privacy promise or AGENTS.md get a second AI review instead of a label from you. You approve checkpoints (`develop` → `main`) and deploys.
  - One exception: a PR that changes `.github/workflows/**` (rare, CI changes only). The merge script refuses it, because such a PR could rewrite its own checks. The thread asks you to merge it (Squash) after reading its plain summary.

Note: there is no bot account. Agents use your GitHub account, so GitHub cannot tell their actions from yours. Nothing on GitHub stops an agent from merging into `main`. What stops it is the rule in AGENTS.md, the deny list in `.claude/settings.json`, and the required checks.

## Your Mac (deep audits)

- [ ] **8. Install agy (Antigravity CLI)** and sign in once by running `agy` in Terminal. Headless runs reuse that sign-in.
  - Run `agy models` and tell a thread the exact slug for Gemini 4 Hydrogen. `scripts/audit.sh` assumes `gemini-4-hydrogen`.
  - Check `jq` is installed (`jq --version`). It comes with macOS 15 and later.
- [ ] **9. Set up a local thread** with your `kalpitt/desk` clone, so Claude can run `scripts/audit.sh` at each checkpoint and for PRs labelled `needs-agy-review` or `needs-agy-guard-review`. The first run is a live test of the script.
- Terms note: Antigravity's terms (updated about 30 Nov 2026) allow running the unmodified agy in headless mode and "calling it as a tool or subagent from another harness". The audit uses your Antigravity quota.

## Cloudflare

- [ ] **10. Account.** Use the Cloudflare account that holds the kalpit.me zone.
- [x] **11. No need to create the Worker by hand.** The first `wrangler deploy` creates the `desk` Worker (corrected 6 Dec).
- [x] **12. Deploy token** (done 6 Dec). Cloudflare API tokens cannot be limited to one Worker: the narrowest is **Account → Workers Scripts → Edit** on your account only (corrected 6 Dec). **No zone rights, no Workers Routes, no DNS.** So the token can change any Worker on the account; that is why it lives only in the `production` Environment, which waits for your Approve click.
  - Add it as `CLOUDFLARE_API_TOKEN` under Repo → Settings → Environments → `production` → **Environment secrets** (not repo secrets), so only the deploy job you approve can read it.
  - Add the account ID there too, as `CLOUDFLARE_ACCOUNT_ID`.
- [ ] **13. Attach desk.kalpit.me** (an agent does it after the first deploy, from your Mac session in your signed-in Chrome; the deploy token gets no zone rights). Workers & Pages → desk → Settings → Domains & Routes → Add → Custom Domain → `desk.kalpit.me`. Cloudflare makes the DNS record and certificate. Delete any existing `desk` CNAME first.
  - Until then the live smoke test fails on the domain checks; that is expected for the very first deploy only.
- [ ] **14. Web Analytics** (can wait until after launch, decided 6 Dec). Dashboard → Web Analytics → add desk.kalpit.me. Cookie-free. Copy the site token (32 characters, not a secret) into Repo → Settings → Secrets and variables → Actions → **Variables** tab → New repository variable `CF_BEACON_TOKEN`. Without it the site deploys with no counter.
- **If a deploy breaks the site:** follow [ROLLBACK.md](ROLLBACK.md). Each deploy waits for your Approve click, then a live smoke test runs.

## kalpit.me

- [ ] **15. Keep kalpit.me/desk as a redirect** to desk.kalpit.me on the kalpit.me site. Nothing in this repo touches it.

## After launch

- [ ] **16. Search Console and Bing Webmaster Tools.** Verify desk.kalpit.me yourself (DNS or HTML file) and submit `sitemap.xml`.

## Reviews

- [x] **17. Gemini 4 Neon review.** Done 6 Dec 2026: [answer](reviews/2026-12-06-neon-phase0.md), [our check of it](reviews/2026-12-06-neon-phase0-response.md).
- [ ] **18. Say "go"** for Phase 1. Decisions done 6 Dec 2026.
