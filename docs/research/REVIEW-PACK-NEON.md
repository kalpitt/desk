# Review pack for Gemini 4 Neon

How to use: open the Gemini app, pick Gemini 4 Neon, and paste everything below the line. Neon cannot see the repo, so the pack is self-contained. Paste its answer back into the project chat.

---

You are reviewing the plan for **Desk**, a free set of everyday browser tools at desk.kalpit.me, built by one person (Kalpit) with AI coding agents. It is portfolio proof: "100+ tools built with AI agents, every one reliable, safe and tested." Quality beats speed.

Your job: find mistakes, risks and gaps before any code is written. Be blunt. If you are not sure a fact is current (versions, CVEs, browser support, Google or Cloudflare behaviour), say so instead of guessing. Facts below were checked on 5 Dec 2026.

## 1. Fixed decisions (do not argue these unless one is clearly unsafe or impossible)

- **Repo:** public GitHub repo `kalpitt/desk`, written from scratch. GitHub Pages stays off.
- **Hosting:** Cloudflare Workers Static Assets (assets only, no Worker script), deployed from `main` only. Agents get a token that can deploy only this Worker: no DNS or zone rights. Kalpit attaches the custom domain in the dashboard.
- **Privacy:** "Your files never leave your device." All processing in the browser. No cookies or trackers; one cookie-free counter (Cloudflare Web Analytics). All libraries self-hosted. Strict CSP with `'wasm-unsafe-eval'` but never `'unsafe-eval'`.
- **Scope:** launch with 50 tools (PDF 14, Images 12, Text 8, Developer & data 8, Security 4, Converters & files 4), then 15–20 a week to 100+. No finance calculators, no audio/video, no AI tools at launch.
- **Licences:** MIT, Apache-2.0, BSD, ISC only. Banned: MuPDF, Ghostscript WASM, heic2any (all AGPL/LGPL inside).
- **Design:** "Paper desk": grid-paper edges, tools as index cards in the directory, flat white work area, rubber stamp on finish. Bricolage Grotesque headings, Inter body, system monospace for numbers. No glass, gradients, glows, heavy shadows.
- **Voice:** plain, short, specific. Banned words: seamless, effortless, powerful, supercharge, elevate, "Oops". No exclamation marks, no emoji, no fake numbers.
- **Agent rules:** (1) stopping to escalate is success; never weaken, skip or delete a test or check; no inline "ignore" comments. (2) Tests check real outcomes (file opens, is actually smaller, text stays selectable, Hindi and ₹ survive). (3) Test files are made up, never real personal data. (4) No secrets in code or logs. (5) One shared tool frame (ToolShell) owns layout, buttons, wording and errors; each tool supplies only name, options and processing code. (6) Heavy work in a Web Worker with Cancel, memory caps, zip-bomb and regex time limits, sanitised SVG/HTML previews. (7) Auto-merge only for PRs inside one tool's folder that pass every check plus a Claude review and a Gemini 4 Hydrogen review; everything else waits for Kalpit.
- **CI checks planned:** build, tests, Vale with the `ai-tells` package on built HTML, Impeccable design checks with inline ignores off, Claude review, Gemini 4 Hydrogen review (free AI Studio key).

## 2. Proposed launch tools (50)

- **PDF (14):** Merge, Compress, Split, JPG/images to PDF, PDF to JPG, Sign (draw/type/upload; says it is not a certified e-signature), Edit (add text, whiteout, shapes; does not edit existing text), Organize pages, Rotate, Add page numbers, Add watermark, Fill form, PDF to text, Crop.
- **Images (12):** Compress (quality slider and target size in KB), Resize (pixels, percent, KB, passport/form presets), HEIC to JPG, WebP to JPG, WebP to PNG, PNG to JPG, JPG to PNG, Crop, Convert to WebP/AVIF, Rotate and flip, Watermark, Blur or pixelate part of an image.
- **Text (8):** Word and character counter (correct for Hindi via `Intl.Segmenter`), Case converter, Text compare (diff), Remove line breaks, Remove duplicate lines, Sort lines, Find and replace (regex with time limit), Lorem ipsum.
- **Developer & data (8):** JSON formatter, Base64, Unix timestamp, URL encode/decode, UUID (v4, v7), JWT decoder (no signature check, says so), CSV ↔ JSON, Hash generator.
- **Security (4):** Password generator (`crypto.getRandomValues` only), Protect PDF (AES-256), Unlock PDF (needs the password; never cracks), Remove photo metadata (shows what was found first).
- **Converters & files (4):** QR code generator, QR code scanner (shows content before opening a link), Create ZIP, Extract ZIP (zip-bomb limits).
- **Left out on purpose:** Word/Excel/PowerPoint ↔ PDF (no permissive browser library keeps layouts), remove background (AI), OCR (pending decision), audio/video.

## 3. Library list

| Need | Pick | Licence | Size (gzip) | Last release | Known problems |
| --- | --- | --- | --- | --- | --- |
| Render and read PDF | pdfjs-dist 6.5.438 | Apache-2.0 (bundled WASM BSD/MIT) | 136 KB + 378 KB worker | 2026-11-01 | CVE-2024-4367 (fixed); we set `isEvalSupported: false`, `enableScripting: false` |
| Write, merge, split, edit PDF | @cantoo/pdf-lib 2.11.1 (fork; original pdf-lib last released 2021) | MIT, pulls in tslib (0BSD) | 253 KB | 2026-09-15 | Maintainers "cannot guarantee support"; likely breaks Devanagari conjuncts (plan: shape with harfbuzzjs first) |
| Encrypt, unlock, lossless compress | qpdf 12.2.0 as WASM (`@neslinesli93/qpdf-wasm` 0.3.1) | ISC wrapper, qpdf Apache-2.0 | 443 KB | 2026-11-03 | One-person build, about one release a year; random source for encryption not yet checked |
| Compress PDF images | Our own: qpdf + pdf-lib + mozjpeg; re-encode only if smaller; never rasterise pages | — | — | — | Results on vector-heavy PDFs will be modest |
| Backup PDF renderer | @embedpdf/pdfium 2.15.1 | MIT + BSD-3 | 2.1 MB | 2026-09-16 | Heavy; backup only |
| JPEG, WebP, PNG, AVIF encode | @jsquash/* (Squoosh codecs) | Apache-2.0, codecs BSD/IJG/MIT | JPEG 59 KB, WebP 114 KB, AVIF 1.1 MB | 2025-05 to 2026-01 | No npm release in 12 months; AVIF uses libavif 1.0.1 with CVE-2025-48174/48175 (fixed in 1.3.0); AVIF codec licence files not shipped |
| Resize | pica 10.0.3 | MIT | small | 2026-08-15 | We avoid `@jsquash/resize`'s hqx (unclear licence) |
| HEIC | None. Plan: browser decoder (Safari 17+), then WebCodecs HEVC + our own HEIF parser, then a plain message | Our code MIT | — | — | All HEIC libraries are LGPL; WebCodecs HEVC support is partial |
| ZIP | fflate 0.8.3; @zip.js/zip.js 2.25.1 for AES and ZIP64 only | MIT; BSD-3 | 13 KB; 90 KB | 2026-05; 2026-11 | — |
| Hindi shaping and font subsetting | harfbuzzjs 1.6.4 | MIT | 179 KB + 275 KB | 2026-10-22 | — |
| Fonts | Inter, Bricolage Grotesque (₹ only in `latin-ext` subset), Noto Sans Devanagari (Hindi) | OFL-1.1 (pending decision) | per subset | 2026-07 | — |
| QR | qrcode 1.5.4 (make), zxing-wasm 3.1.8 (scan) | MIT; MIT + Apache-2.0 | ~40 KB; 411 KB | 2024-08; 2026-11 | — |
| Hashes | Web Crypto + hash-wasm 4.13.0 | MIT | 79 KB | 2026-11-07 | — |
| Worker messaging | comlink 4.4.2 | Apache-2.0 | ~4 KB | 2024-11 | — |
| Sanitise previews | DOMPurify 3.5.1 | Apache-2.0 option of MPL-2.0/Apache-2.0 | ~22 KB | 2026-12-02 | — |
| Text and dev tools | yaml (ISC), papaparse (MIT), fast-xml-parser (MIT, entities off), smol-toml (BSD-3), diff (BSD-3), marked + DOMPurify, jsonrepair (ISC), jose (MIT), @zxcvbn-ts/core (MIT), cronstrue (MIT) | — | — | 2025–2026 | npm `xlsx` 0.18.5 has CVEs; fixed SheetJS builds only on their CDN (only if a spreadsheet tool goes in) |

## 4. Platform facts that shaped the plan

- Adding a custom domain from Wrangler needs zone "Workers Routes" rights, so Kalpit attaches it in the dashboard and the agent token is Editor on one Worker only (scoped tokens exist since Sep 2026).
- `_headers` (CSP) applies only to static asset responses, so the site stays assets-only.
- Gemini 4 Neon has no free API tier; Hydrogen does. Free-tier limits are not published. Free-tier prompts may be used to improve Google products and read by human reviewers.
- Gemini CLI headless mode cannot force a JSON schema, so reviews would call the API directly with `response_format` and a schema.
- Vale has no flag to ignore its own `<!-- vale off -->` comments, so a grep check would enforce "no inline ignores".
- Impeccable 4.13.2 flags Inter as `overused-font` (failing).
- Rule 7 on GitHub: ruleset with PR required, 0 general approvals, code owner review required, `CODEOWNERS` = `* @kalpitt` with tool folders unowned, plus required checks and squash-only merges. Untested.
- Search: flat pre-rendered HTML pages, one per tool; only `WebSite` and `BreadcrumbList` structured data (FAQ rich results were retired in 2026); the main risk is Google's "scaled content abuse" policy for 100 similar pages.

## 5. Open questions (Kalpit's recommendation in brackets)

1. Inter fails Impeccable: turn off only that rule in project config, or change the body font? [turn off the rule]
2. Allow OFL-1.1 for fonts only? [yes]
3. Accept 0BSD (tslib)? [yes]
4. HEIC: launch with browser + WebCodecs + message, or drop until a decoder matures? [launch with message]
5. Build qpdf and the AVIF encoder from source: before launch, or pin and hash-check now and build after launch? [after launch]
6. Does OCR (tesseract.js) count as "AI"? [no, add after launch]
7. Word ↔ PDF: 1-day feasibility spike after the first 3 tools, or leave out until 100+? [spike]
8. Add Sign PDF and Edit PDF to the 50, moving Protect and Unlock PDF to Security? [yes]
9. Unit converter in the first weekly batch? [yes]
10. Target size in KB on Compress and Resize image? [yes]
11. Count one tool with options as one tool (merge near-duplicates)? [yes]
12. "Runs on this device" line inside every tool? [yes]
13. Show each tool's real limits inside the tool? [yes]
14. Flat (`/merge-pdf`) or nested (`/pdf/merge`) URLs? [flat]
15. Plain `WebApplication` markup without ratings? [skip]
16. New CI checks: no request to any other host; duplicate tool-page text over ~50%; Lighthouse budgets (performance 95+, SEO 100, accessibility 100, initial JS under ~50 KB); fail on `vale off` comments? [all yes]
17. Gemini Hydrogen review via direct API call with a JSON schema, instead of Gemini CLI? [API call]

## 6. Answer format wanted

Reply in Markdown with exactly these sections, in this order. Keep each item to one or two sentences.

**A. Open questions.** One row per question 1 to 17:

| # | Your answer | Agree with Kalpit's rec? (Yes / No / Partly) | Reason | Confidence (High / Medium / Low) |

**B. Top 5 risks** to "reliable, safe and tested", most serious first. For each: the risk, why it matters, and one concrete fix.

**C. Library concerns.** Any pick above you would change, with the replacement, its licence, and a source link. Say "none" if none.

**D. Missing.** Anything a plan like this usually needs that is not here (tools, checks, tests, security headers, accessibility, failure cases). Maximum 10 items.

**E. Facts you could not verify** or think may be out of date. List them; do not guess.

Do not rewrite the plan, write code, or praise it. Only issues and answers.
