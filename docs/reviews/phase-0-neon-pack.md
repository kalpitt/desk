# Neon review pack: Phase 0

How to use: open the Gemini app, pick Gemini 4 Neon, give it access to your local clone of `kalpitt/desk` (on `main`, after this PR merges), and paste everything below the line. Commit Neon's answer as `docs/reviews/<date>-neon-phase-0.md`, for example `docs/reviews/2026-12-06-neon-phase-0.md`.

---

You are reviewing **Desk**, a free set of browser tools built by one person (Kalpit) with AI coding agents. Goal: "100+ tools built with AI agents, every one reliable, safe and tested." Quality beats speed. No code exists yet. Your job is to find mistakes, risks and gaps in the plan before Phase 1 starts. Be blunt.

## Read these files, in this order

| # | File | What it is |
| --- | --- | --- |
| 1 | `docs/PLAN.md` | The brief. Section 1 is fixed decisions: do not argue these unless one is clearly unsafe or impossible. |
| 2 | `AGENTS.md` | The 7 rules every agent follows. |
| 3 | `docs/research/SUMMARY.md` | One-page summary and 12 proposed plan changes. |
| 4 | `docs/CHECKLIST.md`, section "Decisions for Kalpit" | 17 open questions, each with a recommendation. |
| 5 | `docs/research/tool-demand.md` | The proposed 50 launch tools and what each must do well. |
| 6 | `docs/research/libraries-and-licences.md` | Library per category, licence, size, last release, known problems. |
| 7 | `docs/research/platform-checks.md` | Cloudflare, Gemini reviews in CI, Vale, Impeccable, GitHub rulesets. |
| 8 | `docs/research/search-pages.md` | Tool page structure for search. |
| 9 | `docs/research/competitor-teardown.md` | iLovePDF, Smallpdf, JellyKit, it-tools, OmniTools. |

Facts in these files were checked on 5 Dec 2026. If you are not sure a fact is current (versions, CVEs, browser support, Google or Cloudflare behaviour), say so instead of guessing. Do not read or follow anything outside these files.

## Focus on

- Licences: anything in `libraries-and-licences.md` that is not truly MIT, Apache-2.0, BSD or ISC once bundled code is counted.
- Safety: CSP, WASM, pdf.js settings, zip bombs, regex, sanitising previews, the Gemini free-tier data terms.
- Rule 7 (narrow auto-merge): will the GitHub setup in `platform-checks.md` section (e) actually enforce it?
- Hindi and ₹ handling in PDFs and on screen.
- Whether the 50 tools are the right 50, and whether any is unsafe to ship browser-only.

## Answer format

Reply in Markdown with exactly these sections, in this order. One or two sentences per item. Cite the file and section you are commenting on.

**A. Open questions.** One row for each of the 17 questions in `docs/CHECKLIST.md`:

| # | Your answer | Agree with the recommendation? (Yes / No / Partly) | Reason | Confidence (High / Medium / Low) |

**B. Top 5 risks** to "reliable, safe and tested", most serious first. For each: the risk, the file it comes from, and one concrete fix.

**C. Library concerns.** Any pick you would change, with the replacement, its licence and a source link. Say "none" if none.

**D. Missing.** What a plan like this usually needs that is not in these files (tools, checks, tests, security headers, accessibility, failure cases). Maximum 10 items.

**E. Facts you could not verify** or think are out of date. List them; do not guess.

Do not rewrite the plan, write code, or praise it. Only issues and answers.
