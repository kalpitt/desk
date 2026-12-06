# Phase 0 summary

Written 5 Dec 2026 from the five Phase 0 reports. One page. Decisions for Kalpit are in [CHECKLIST.md](../CHECKLIST.md#decisions-for-kalpit) (17 items, each with a recommendation).

| Report | File |
| --- | --- |
| Tool demand | [tool-demand.md](tool-demand.md) |
| Libraries and licences | [libraries-and-licences.md](libraries-and-licences.md) |
| Competitor teardown | [competitor-teardown.md](competitor-teardown.md) |
| Search pages | [search-pages.md](search-pages.md) |
| Platform checks | [platform-checks.md](platform-checks.md) |

> **Decided 6 Dec 2026.** Kalpit answered every question below. Answers: [CHECKLIST.md](../CHECKLIST.md). Launch list: [LAUNCH-50.md](../LAUNCH-50.md).

## What we learned

1. **The plan holds.** Category split, hosting, privacy promise and design all survive the research. No fixed decision needs to be reversed.
2. **Desk has a real gap to fill.** iLovePDF and Smallpdf upload files to their servers. The browser-only rivals still load analytics (two of them third-party). None of the five sends a CSP header or publishes tests.
3. **PDF and image tools carry the traffic.** PDF sites are 10 to 100 times bigger than text or developer sites. India is the biggest country for iLovePDF, Smallpdf and iLoveIMG. Volumes are Semrush/Ahrefs estimates, not Google data.
4. **Every library we need has a permissive option, with three gaps:** HEIC in Chrome and Firefox, strong PDF compression (we build our own from qpdf + pdf-lib + mozjpeg), and Word/Office to PDF with layout kept.
5. **Hindi needs extra work.** pdf-lib can break Devanagari conjuncts, so text written into PDFs must be shaped with harfbuzzjs first. ₹ is only in the `latin-ext` subset of Inter and Bricolage.
6. **Search risk is templated pages,** not missing markup. Each tool page needs facts true only of that tool. FAQ and HowTo rich results are gone; use only `WebSite` and `BreadcrumbList`.
7. **Four platform facts conflict with the brief** (changes 6 to 9 below).

## Proposed changes to the plan

| # | Change | Why | Decision |
| --- | --- | --- | --- |
| 1 | Add **Sign PDF** and **Edit PDF (add text)** to the 50. Protect and Unlock PDF move to Security to make room. | Sign is 19% of Smallpdf use; "pdf editor" is 2.74M/month in India | 8 |
| 2 | Keep **Word ↔ PDF** out of launch; 1-day feasibility spike after Phase 1 | No permissive browser library keeps layouts | 7 |
| 3 | **Target size in KB** on Compress and Resize image, plus passport/form presets | Indian exam and government forms ask for exact sizes | 10 |
| 4 | **HEIC to JPG** ships with the browser's own decoder, then WebCodecs, then a plain message | All HEIC libraries are LGPL | 4 |
| 5 | Build **Compress PDF** ourselves; never turn pages into images | Ghostscript and MuPDF are AGPL | None, follows the brief |
| 6 | Kalpit attaches **desk.kalpit.me** in the Cloudflare dashboard; the agent token is Editor on the Desk Worker only | Adding a domain from Wrangler needs zone rights the agents must not have | None, checklist item |
| 7 | Inter fails Impeccable's `overused-font` rule: allowlist only Inter in project config (`impeccable ignores add-value`), or change font (corrected 6 Dec 2026) | Every page fails CI otherwise | 1 |
| 8 | Gemini Hydrogen reviews call the API directly with a JSON schema, not Gemini CLI | The CLI cannot force a schema | 17 |
| 9 | Add a small CI check that fails on `<!-- vale off -->` comments | Vale cannot ignore its own inline-off comments | 16d |
| 10 | Add CI checks: no request to any other host, duplicate tool-page text, Lighthouse budgets | Keeps the privacy promise and page quality testable | 16a–c |
| 11 | ToolShell shows "Runs on this device" and each tool's real limits | Strongest trust signal seen in the teardown | 12, 13 |
| 12 | Allow **OFL-1.1** fonts and **0BSD** (tslib) | Every candidate font is OFL; the pdf-lib fork pulls in tslib | 2, 3 |

## Rules Phase 1 must follow (from the reports, no decision needed)

- Self-host every JS, WASM and font file. Pin exact versions and check hashes.
- Load heavy WASM only when a tool opens (AVIF 1.1 MB, qpdf 443 KB, pdf.js worker 378 KB).
- pdf.js: `isEvalSupported: false`, `enableScripting: false`.
- CSP allows `'wasm-unsafe-eval'`, never `'unsafe-eval'`. Stay assets-only so `_headers` applies to every response.
- Ship `/licenses` with the codec notices jSquash leaves out (libavif, libaom + AOM patent licence).
- Flat lowercase URLs served as pre-rendered HTML, `not_found_handling = "404-page"`, `workers_dev: false`.

## Not verified yet (test in Phase 1)

- Whether `wrangler deploy` keeps a custom domain added in the dashboard.
- Whether "code owner review" with 0 general approvals gives rule 7's auto-merge split.
- Whether pdf-lib really drops Hindi glyph positioning (test with "श्री").
- Whether `scripts/audit.sh` runs agy headless as written (first live run on Kalpit's Mac).

## Next

1. Kalpit works through the setup steps in [CHECKLIST.md](../CHECKLIST.md).
2. Kalpit pastes [docs/reviews/REVIEW-PACK-NEON-PHASE0.md](../reviews/REVIEW-PACK-NEON-PHASE0.md) into Gemini 4 Neon (with the repo folder shared) and commits the answer to `docs/reviews/`.
3. Kalpit makes the 17 decisions and says "go" for Phase 1: foundations, then Merge PDF, Compress image, Word counter, one at a time.
