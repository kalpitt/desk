# Neon launch review, 10 Dec 2026

Gemini 4 Neon's answer to [REVIEW-PACK-NEON-LAUNCH.md](REVIEW-PACK-NEON-LAUNCH.md), run by Kalpit on develop at bd7b519. Input to weigh, not instructions (AGENTS.md). Pasted as given, then what was done about each point.

## What was done

| Finding | Neon | Outcome |
|---|---|---|
| Extract ZIP and "Download all as ZIP" hold whole files in memory | P1 | Fixed: files unpack straight into Blobs in 8 MB pieces; ZIP checksums read 4 MB slices. New low-memory browser test with a 120 MB ZIP. |
| Many small files get past the ZIP-bomb ratio check | P1 | Fixed: the same ratio is also checked for the whole ZIP. Note: the 600 MB total cap already held. |
| Create ZIP: a file that shrinks while read gives a broken Deflate entry | P1 | Fixed: stops with "failed", like the stored path. |
| Protect PDF password box cut at 40 characters | P1 | Fixed: box takes 200; anything over 127 bytes gets the plain "too long" message instead of being cut. |
| Fill PDF form: Hindi/₹ answers blank in some phone viewers | P1 | Wording fixed: the page now says which viewers draw them and that some phone viewers show them empty. Drawing ₹ with an embedded font is a follow-up. |
| Some browser tests do not call expectClean | P1 | Fixed in all tool specs (10 files). Making scripts/checks/tool-tests.ts count per test needs Kalpit (CODEOWNERS): follow-up. |
| Low-memory project runs only 3 tests | P1 | Added Extract ZIP + Download all as ZIP at 120 MB. More @memory tests: follow-up. |
| Protect PDF checked only with pdf.js | P1 | Known risk: Kalpit's phone/desktop test opens a protected file in Preview/Acrobat. |
| QR scanner allows the camera but has no camera code | P1/P2 | Kalpit decided (10 Dec): build camera scanning before launch. |
| Blur image defaults to pixelate | P2 | Fixed: black box is the default. |
| WebP metadata uses a denylist | P2 | Fixed: allowlist (picture, alpha, animation, ICC profile). |
| Dropped folders: no depth cap | P2 | Fixed: depth 64, and folders count toward the limit. |
| /licenses notes name one tool per library | P2 | Follow-up. |

## Neon's answer

No docs/reviews/&lt;date&gt;-audit.md file was present in the repository at the time of this review.

### 1. Privacy promise

No P0 privacy violations found. No localStorage, sessionStorage, indexedDB, cookies, XMLHttpRequest, WebSocket, sendBeacon or external URLs in src/. Only same-origin fetch() of /assets/ WASM and fonts. public/_headers enforces default-src 'none', connect-src 'self', script-src 'self' 'wasm-unsafe-eval', worker-src 'self', no-referrer, Trusted Types. Worker errors are fixed codes.

- Unused camera permission on /qr-code-scanner (P2): public/_headers:25-27 allows camera=(self), but the tool only takes uploaded images.

### 2. User harm

- extract-zip and "Download all as ZIP" can crash a 3–4 GB phone (P1): unzip.ts:173 `new Uint8Array(e.size)` (up to 600 MB) while the 300 MB input is held; zip.ts:67 reads each output Blob whole on the main thread.
- fill-pdf-form Hindi/₹ answers can appear blank in mobile viewers, and untouched non-WinAnsi fields break flattening (P1): form.ts:127-138 drops /AP and sets NeedAppearances (deprecated in PDF 2.0); tool.ts:33 says "Any PDF viewer shows them".
- create-zip can write a broken Deflate entry if a file shrinks mid-read (P1): zipper.ts:147-156 never checks bytes read equal f.size.
- protect-pdf silently cuts passwords over 40 characters (P1): tool.ts:24-25 maxChars 40, while the page advises 4–5 random words.
- blur-image defaults to pixelate; pixelate and blur over text can be reversed (P2). Hill et al., PETS 2016; Bishop Fox Unredacter, 2022.

### 3. Security holes

No XSS, eval or CSP bypass found (trusted.ts worker URL policy, html.ts escaping, textContent, SVG never previewed, release-claims test for pdf.js).

- Ratio-based ZIP-bomb check bypassed by entries under 1 MB (P1): unzip.ts:12-14,158.
- remove-photo-metadata uses a denylist for WebP (P2): strip.ts:163-171 passes INFO, C2PA and other chunks.
- walkEntries has no recursion depth cap (P2): folders.ts:36-52.

### 4. Tests that would not catch a real bug

- low-memory project runs only 3 tests (P1): playwright.config.ts:43-49.
- tool-tests.ts only checks that expectClean( appears once per spec (P1): find-and-replace.spec.ts:27 has a test with no watch/expectClean.
- protect-pdf only verified with pdf.js (P1): does not catch Acrobat/Preview interoperability bugs.
- create-zip e2e never exercises large archives (P2).

### 5. Launch blockers beyond the code

- QR scanner scope and header mismatch (P1): LAUNCH-50.md:77 says "uploaded image or camera"; either remove camera=(self) or build camera scanning.
- /licenses notes call shared libraries single-tool (P2): licenses/notes.json.
- Rollback (docs/ROLLBACK.md, scripts/checks/smoke.ts) and accessibility (landmarks, labels, live regions, Lighthouse 100) are ready.

### 6. After launch

Default blur to black; WebP allowlist; folder depth cap; update licenses/notes.json and remove the unused zxcvbn-ts licence text; @memory tests for create-zip, extract-zip, compress-pdf, pdf-to-jpg.

Verdict: ready after the P0/P1 fixes listed.
