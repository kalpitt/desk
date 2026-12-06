# Libraries and licences

Phase 0 research, item 2. Checked on 5 December 2026.

## How this was checked

- **Licence:** read from the LICENSE files inside the published npm package, the code we would actually ship. For WebAssembly (WASM) builds, I also looked for the licence of each bundled C/C++/Rust codec.
- **Last release and release count:** from the npm registry (`registry.npmjs.org/<name>`).
- **Size:** the shipped file, gzip -9. Brotli on Cloudflare is usually 10–20% smaller.
- **Known problems:** from CVE databases and issue trackers. Each one links its source.
- **Not checked:** GitHub commit activity. The GitHub API was not open to this session, so "maintained" here means "has npm releases".

Allowed licences: MIT, Apache-2.0, BSD-2/3-Clause, ISC. Fonts are OFL-1.1, which needs Kalpit's decision (question Q1).

---

## 1. Recommended stack (short version)

| Need | Pick | Licence | Size (gz) | Last release | Releases, last 12 months |
|---|---|---|---|---|---|
| Read and render PDF | **pdfjs-dist** 6.5.438 | Apache-2.0 | 136 KB main + 378 KB worker | 2026-11-01 | 11 |
| Write, merge, split, edit PDF | **@cantoo/pdf-lib** 2.11.1 (maintained fork of pdf-lib) | MIT | 253 KB | 2026-09-15 | 21 |
| Encrypt and unlock PDF, lossless compress | **qpdf 12.2.0 as WASM** (`@neslinesli93/qpdf-wasm` 0.3.1) | ISC wrapper; qpdf Apache-2.0 | 443 KB | 2026-11-03 | 1 |
| Compress PDF (images inside) | **Build it ourselves**: qpdf + pdf-lib + mozjpeg (see section 3) | — | — | — | — |
| JPEG, WebP, PNG, AVIF, JXL encoding | **@jsquash/\*** (Squoosh codecs) | Apache-2.0, codecs BSD/IJG/MIT | JPEG 59 KB, WebP 114 KB, AVIF 1.1 MB, oxipng 76 KB | 2025-05 to 2026-01 | 0 |
| Resize images | **pica** 10.0.3 | MIT | small | 2026-08-15 | — |
| HEIC | **Gap.** No permissive decoder is ready. See section 4. | — | — | — | — |
| ZIP | **fflate** 0.8.3; **@zip.js/zip.js** 2.25.1 only for AES-encrypted ZIPs | MIT; BSD-3 | 13 KB; 90 KB | 2026-05; 2026-11 | 5; 75 |
| Text shaping and font subsetting (Hindi in PDFs) | **harfbuzzjs** 1.6.4 | MIT | 179 KB shaper, 275 KB subsetter | 2026-10-22 | 26 |
| Fonts with ₹ and Hindi | **Noto Sans Devanagari** (Hindi), Inter and Bricolage (₹ only) | **OFL-1.1** (Q1) | per subset | 2026-07 | — |
| QR and barcodes | **qrcode** 1.5.4 (make), **zxing-wasm** 3.1.8 reader (scan) | MIT; MIT + zxing-cpp Apache-2.0 | ~40 KB; 411 KB | 2024-08; 2026-11 | —; 13 |
| Hashes | Web Crypto (built in) + **hash-wasm** 4.13.0 for MD5, CRC32, bcrypt, argon2 | MIT | 79 KB (all algorithms; import one at a time) | 2026-11-07 | — |
| Worker messaging | **comlink** 4.4.2 | Apache-2.0 | ~4 KB | 2024-11 | 0 |
| Clean SVG and HTML previews | **DOMPurify** 3.5.1 | MPL-2.0 **or** Apache-2.0: we use Apache-2.0 | ~22 KB | 2026-12-02 | — |

Text and developer tools (all pass the licence check; full table in section 6): `yaml` (ISC), `papaparse` (MIT), `fast-xml-parser` (MIT), `smol-toml` (BSD-3), `diff` (BSD-3), `marked` (MIT), `sql-formatter` (MIT), `jsonrepair` (ISC), `jose` (MIT), `@zxcvbn-ts/core` (MIT), `culori` (MIT), `cronstrue` (MIT), `uuid` (MIT). The word counter needs no library: `Intl.Segmenter` is built into browsers and splits Hindi words correctly.

---

## 2. PDF

| Library | Version | Licence (checked at source) | Size | Last release | Verdict |
|---|---|---|---|---|---|
| pdfjs-dist | 6.5.438 | Apache-2.0. Bundled WASM: OpenJPEG BSD-2, JBIG2 (from PDFium) BSD-3, qcms MIT, QuickJS MIT. Each has its own LICENSE file in `wasm/`. | 136 KB + 378 KB worker | 2026-11-01 | **Use** to render thumbnails and previews, extract text, and turn PDF pages into images. |
| @cantoo/pdf-lib | 2.11.1 | MIT. Dependencies: culori MIT, fflate MIT, node-html-better-parser MIT, html-entities MIT, tslib **0BSD** | 253 KB | 2026-09-15 | **Use** for merge, split, rotate, reorder, delete pages, images to PDF, page numbers, watermark, and fill or flatten forms. It also has `encrypt()` (AES-256). |
| pdf-lib (original) | 1.17.1 | MIT | — | **2021-11-06** | **Avoid.** No release in 5 years. The fork above keeps the same API. |
| qpdf WASM (`@neslinesli93/qpdf-wasm`) | 0.3.1, which is qpdf 12.2.0 | ISC wrapper. Inside: qpdf Apache-2.0, zlib, libjpeg-turbo 2.1.1 (BSD/IJG). Crypto is qpdf's own "native" code, with no OpenSSL or GnuTLS (checked in the WASM's text strings). | 443 KB | 2026-11-03 | **Use** for protect and unlock, repair, linearise, and lossless compression (`--object-streams=generate --recompress-flate`). |
| @embedpdf/pdfium | 2.15.1 | MIT wrapper, PDFium BSD-3 (plus FreeType's BSD-style licence) | **2.1 MB** | 2026-09-16 | **Keep as a backup** if pdf.js renders a file badly. Too heavy to be the default. |
| jspdf | 4.2.1 | MIT | — | 2026-03-17 | Not needed: pdf-lib covers its jobs. |
| mupdf | 1.28.6 | **AGPL-3.0** | — | — | **Banned** (brief). |
| Ghostscript WASM | — | **AGPL-3.0** | — | — | **Banned** (brief). |

**Known problems**

- **Hindi text written into a PDF (page numbers, watermark, text stamp):** pdf-lib places glyphs by advance width only, so Devanagari conjuncts and matras can come out broken. The same class of bug is open for Arabic ([pdfme/pdf-lib#10](https://github.com/pdfme/pdf-lib/issues/10)), and other PDF libraries have the same Devanagari bug ([fpdf2#365](https://github.com/py-pdf/fpdf2/issues/365), [PDFBOX-4802](https://issues.apache.org/jira/browse/PDFBOX-4802)). That pdf-lib drops GPOS positioning is my reading of its code, not tested yet. **Fix:** shape the text with harfbuzzjs, then draw glyph IDs at the positions it returns. Phase 1 needs a test that checks "श्री" survives.
- **pdf.js security:** an earlier font bug ran JavaScript ([CVE-2024-4367](https://nvd.nist.gov/vuln/detail/CVE-2024-4367), fixed in 4.2.67). Always set `isEvalSupported: false` and `enableScripting: false`, and do not load the QuickJS sandbox.
- **Extracting text from Hindi PDFs** depends on each file's ToUnicode map. Some government PDFs give garbled text. Say so in the tool's wording, and do not promise it.
- **qpdf WASM** is one person's build with about one release a year. Plan: build qpdf from source in our own CI later. qpdf needs random numbers to encrypt; check that the Emscripten build uses `crypto.getRandomValues` (needs a test).
- **@cantoo/pdf-lib:** the maintainers say they build it for their own product and "cannot guarantee support". Pin the version and test it well.
- **tslib is 0BSD**, which is not on our list. It is a public-domain-style licence, more permissive than MIT. Kalpit should confirm it is acceptable (Q4).

## 3. Compress PDF: no ready library, so we build it

Ghostscript, the usual tool, is AGPL. The plan, with only permissive parts:

1. **Lossless (always):** qpdf `--object-streams=generate --compress-streams=y --recompress-flate --compression-level=9`. This usually saves a little on text PDFs. *Unverified estimate; Phase 1 tests will measure it.*
2. **Images (the "Strong" level):** walk the image objects with pdf-lib, decode JPEG and Flate images (with `createImageBitmap` in the worker), shrink them to a target DPI, re-encode them with mozjpeg (`@jsquash/jpeg`), and write them back only if the new image is smaller.
3. **Never** turn pages into images: text must stay selectable (rule 2).
4. JBIG2 and CCITT (scanned black-and-white) images are left as they are.

Tests: the output opens in pdf.js and qpdf `--check`, it is actually smaller, the text layer is the same, and the page count is the same.

## 4. Images

| Library | Version | Licence (checked at source) | Size (gz) | Last release | Verdict |
|---|---|---|---|---|---|
| @jsquash/jpeg (MozJPEG) | 1.6.0 | Apache-2.0; codec libjpeg-turbo (IJG, BSD-3, zlib). Licence file shipped in the package. | enc 59 KB, dec 63 KB | 2025-05-12 | **Use** to encode JPEG. |
| @jsquash/webp (libwebp) | 1.5.0 | Apache-2.0; libwebp BSD-3 (shipped) | enc 114–126 KB | 2025-05-12 | **Use.** |
| @jsquash/png + @jsquash/oxipng | 3.1.1 / 2.3.0 | Apache-2.0; png crate BSD-3-style, oxipng MIT (shipped) | 85 KB + 76 KB | 2025-05 / 2024-06 | **Use** to shrink PNGs losslessly. |
| @jsquash/avif (libavif 1.0.1 + libaom) | 2.1.1 | Apache-2.0; libavif BSD-2, libaom BSD-2 plus the AOM patent licence. **No codec licence file is shipped**, so we must add these notices ourselves. | enc **1.1 MB** | 2025-05-20 | **Use for encoding only, and load it only when needed.** Browsers decode AVIF on their own. |
| @jsquash/jxl (libjxl) | 1.3.0 | Apache-2.0; libjxl BSD-3 (no file shipped) | 514 KB | 2025-07-12 | Not needed at launch. |
| @jsquash/resize | 2.1.1 | Apache-2.0; includes **hqx**. The hqx algorithm was first released under LGPL, and the package's readme says Apache-2.0 with a link to an unrelated repository. | 17 KB | 2026-01-05 | **Do not import `hqx`.** Use pica instead. |
| pica | 10.0.3 | MIT | small | 2026-08-15 | **Use** for high-quality resizing. |
| utif2 | 4.1.0 | MIT | small | 2023-05 | Use if a TIFF tool goes in. |
| gifenc / gifuct-js | 1.0.3 / 2.1.2 | MIT | small | 2021 | Use if a GIF tool goes in. Old, but the GIF format does not change. |
| exifr | 7.1.3 | MIT | ~30 KB | **2021-08** | Reading EXIF only. To remove EXIF, write our own JPEG/PNG segment stripper (about 150 lines, easy to test), or re-encode the image. |
| browser-image-compression | 2.0.2 | MIT | — | 2023-03 | **Avoid**: stale, and adds nothing on top of jsquash and pica. |

**Known problems**

- **jSquash has had no npm release in 12 months** (the last was January 2026), with 12 pull requests waiting. The codec builds are old: libavif 1.0.1 is from 2023.
- **libavif before 1.3.0** has two known bugs, both fixed in 1.3.0 (corrected 6 Dec 2026 after the Neon review):
  - [CVE-2025-48174](https://osv.dev/vulnerability/CVE-2025-48174): integer overflow and **buffer overflow in `makeRoom` (stream.c)**. NVD rates it **9.1 Critical**; MITRE (the CNA) rates it 4.5 Medium.
  - [CVE-2025-48175](https://osv.dev/vulnerability/CVE-2025-48175): integer overflows in `avifImageRGBToYUV` (reformat.c), 4.5 Medium.
  - Inside a WASM sandbox, running on the user's own image, the real risk is low. But shipping a library with an NVD-Critical CVE undercuts the "safe" claim.
  - **Decided 6 Dec 2026:** no AVIF encoding until we build libavif 1.3+ ourselves; qpdf pinned and hash-checked now. **Option:** build the jSquash AVIF codec ourselves with libavif 1.3 or later. Question Q3.
- WASM codecs need memory caps and size limits (rule 6). The AVIF encoder can use hundreds of MB on a 48 MP photo.

### HEIC: no permissive option yet (gap)

| Option | Licence | Status |
|---|---|---|
| heic2any | MIT wrapper, but bundles **libheif (LGPL-3.0)** | **Banned** (brief) |
| libheif-js / heic-decode | **LGPL-3.0** (checked: `libheif-js` package.json) | Not allowed |
| Browser decodes it itself (`<img>`, `createImageBitmap`) | — | **Safari 17+ only** (macOS and iOS). Not Chrome, Edge or Firefox ([caniuse](https://caniuse.com/heic)). |
| WebCodecs `VideoDecoder` (HEVC) + our own HEIF box parser | Our code: MIT | Uses the operating system's licensed HEVC decoder, so there is no patent question for us. Chrome and Edge support is "partial": it depends on the device's hardware and OS. Firefox 137+ is partial ([caniuse](https://caniuse.com/hevc)). |
| heic-rs (pure Rust, compiles to WASM) | MIT OR Apache-2.0 | **Too new**: 0 stars, no releases, no npm package ([repo](https://github.com/tbraun96/heic-rs)). Shipping our own HEVC decoder could also raise HEVC patent questions. That needs Kalpit's decision; I cannot give legal advice. |
| @su-engineering/heic | MIT | v0.1.0, 1 star. Its fallback is libheif-js (LGPL), so only its "native + WebCodecs" part could be used ([repo](https://github.com/su-engineering/heic-web)). |

**Recommendation:** launch HEIC to JPG with this order: 1) the browser's own decoder, 2) WebCodecs HEVC, 3) a plain message: "This browser can't open HEIC files. Try Safari, or on iPhone set Camera › Formats › Most Compatible." Review heic-rs again in 3–6 months. Before launch, test on real iPhone photos *that we take ourselves* (rule 3), including grid tiles, rotation and 10-bit. Question Q2.

## 5. ZIP

| Library | Version | Licence | Size (gz) | Last release | Verdict |
|---|---|---|---|---|---|
| fflate | 0.8.3 | MIT | 13 KB | 2026-05-16 | **Default** for zip, unzip and gzip. Streams data, so memory use can be capped. |
| @zip.js/zip.js | 2.25.1 | BSD-3-Clause | 90 KB | 2026-11-29 | **Use only** for password-protected (AES) ZIPs and ZIP64 files. |
| jszip | 3.10.2 | MIT **or** GPL-3.0 | — | 2026-09 | **Avoid.** It is slower, and the GPL option needs explaining. |

Zip-bomb guard (rule 6): read the central directory first. Refuse if total uncompressed size is over the cap or the ratio is over about 100:1, and count bytes while streaming in case the headers lie.

## 6. Text, developer and security tools

| Need | Library | Version | Licence | Last release | Note |
|---|---|---|---|---|---|
| YAML | yaml | 2.9.1 | ISC | 2026-09 | Safer defaults than js-yaml |
| CSV | papaparse | 5.7.1 | MIT | 2026-11 | Runs in a worker |
| XML | fast-xml-parser | 5.12.1 | MIT | 2026-11 | Turn off entity expansion |
| TOML | smol-toml | 1.9.1 | BSD-3 | 2026-10 | |
| Text diff | diff (jsdiff) | 9.0.0 | BSD-3 | 2026-04 | Run it in a worker with a time limit |
| Markdown preview | marked + DOMPurify | 18.4.0 / 3.5.1 | MIT / Apache-2.0 (chosen) | 2026-11 / 2026-12 | Always clean the output with DOMPurify |
| Code formatting | prettier (standalone) | 3.10.2 | MIT | 2026-12 | Large: load only the plugin needed |
| SQL formatting | sql-formatter | 15.10.0 | MIT | 2026-11 | |
| Fix broken JSON | jsonrepair | 3.15.0 | ISC | 2026-07 | |
| JWT decode | jose | 6.3.0 | MIT | 2026-12 | Or about 20 lines of our own code |
| Password strength | @zxcvbn-ts/core | 4.3.0 | MIT | 2026-11 | Dictionaries are large: load them only when needed |
| Password generator | none: `crypto.getRandomValues` | — | — | — | Never use `Math.random` |
| Hashes | Web Crypto + hash-wasm | 4.13.0 | MIT | 2026-11 | |
| bcrypt | hash-wasm (bcrypt) or bcryptjs | — / 3.0.3 | MIT / BSD-3 | 2026-11 / 2025-11 | |
| Colours | culori | 4.0.2 | MIT | 2025-06 | Also a pdf-lib dependency |
| Cron in plain words | cronstrue + cron-parser | 3.64.0 / 5.10.7 | MIT | 2026-12 / 2026-11 | |
| UUID | `crypto.randomUUID()` (built in) | — | — | — | uuid 14 (MIT) only for v7 |
| Excel files | SheetJS CE from cdn.sheetjs.com | 0.20.2+ | Apache-2.0 | — | **The npm `xlsx` 0.18.5 has known CVEs** ([CVE-2024-22363](https://cdn.sheetjs.com/advisories/CVE-2024-22363.html)). Fixed builds are only on the SheetJS CDN, so we would self-host a file that is not on npm. exceljs (MIT) has had no release since 2023. Only needed if a spreadsheet tool goes in. |
| Word file to HTML | mammoth | 1.13.1 | BSD-2 | 2026-12 | Word to PDF with good layout fidelity: **no permissive browser option (gap)** |

## 7. Fonts (all OFL-1.1, see Q1)

Checked by reading each font's character map with fontTools, using the `@fontsource/*` 5.3.0 files:

| Font | ₹ (U+20B9) | Devanagari | Licence | Note |
|---|---|---|---|---|
| Inter | Yes, **in the `latin-ext` subset only** | No | OFL-1.1 | Loading only `latin` loses ₹. Load `latin-ext`, or make our own subset with ₹ in it. |
| Bricolage Grotesque | Yes, `latin-ext` only | No | OFL-1.1 | Same as Inter |
| IBM Plex Sans (body font, decided 6 Dec 2026) | Yes, `latin-ext` only (checked in `@fontsource/ibm-plex-sans` 5.3.0) | No | OFL-1.1 | No `tnum` feature in the Fontsource files; numbers use system monospace anyway |
| Noto Sans Devanagari | Yes | Yes | OFL-1.1 | **Pick for Hindi**, on screen and embedded in PDFs |
| Mukta | Yes | Yes | OFL-1.1 | Backup choice |

- **Hindi on screen:** add Noto Sans Devanagari to the CSS font stack after Inter, so the browser uses it for Devanagari only.
- **Hindi in PDFs:** embed a subset made with harfbuzzjs (`harfbuzz-subset.wasm`, 275 KB gz). Shape the text with harfbuzzjs first (see section 2).
- Every font Desk uses is OFL. OFL is a free, permissive font licence, and it allows embedding fonts in PDFs and web pages. It is not on the MIT/Apache/BSD/ISC list, so this needs Kalpit's yes.

## 8. Gaps (no permissive option)

1. **HEIC decoding in Chrome and Firefox** without WebCodecs HEVC support (section 4).
2. **Strong PDF compression** like Ghostscript's. We build our own image re-compression (section 3). Results on vector-heavy PDFs will be modest.
3. **Word, Excel or PowerPoint to PDF with good layout fidelity.** No browser library does this. Keep these tools off the launch list.
4. **PDF to Word with layout kept.** Same reason.
5. **OCR**: tesseract.js is Apache-2.0 (7.0.0, December 2025), but it is a machine-learning model. That may count as an "AI tool", which the brief excludes at launch. Q5.

## 9. Questions for Kalpit

- **Q1. Fonts:** OK to use OFL-1.1 fonts (Inter, Bricolage Grotesque, Noto Sans Devanagari)? Every candidate is OFL. Recommended: yes, as a font-only exception, with the OFL text shipped in `/licenses`.
- **Q2. HEIC:** launch with browser + WebCodecs decoding and a plain message on other browsers? Or leave HEIC out until a permissive decoder matures? Recommended: launch with the message.
- **Q3. Own codec builds:** build qpdf and the AVIF encoder from source in our CI, instead of trusting single-maintainer npm builds? Recommended: yes, after launch. For now, pin exact versions and check file hashes.
- **Q4. 0BSD:** accept tslib (0BSD, public-domain style), which @cantoo/pdf-lib pulls in? Recommended: yes, and add 0BSD to the allowed list.
- **Q5. OCR:** does tesseract.js count as "AI" for launch? Recommended: leave it out of the launch list.

## 10. Rules for Phase 1 that follow from this

- Self-host every file: JS, WASM, fonts, pdf.js `cmaps` and `standard_fonts`.
- Ship `/licenses` (third-party notices), including the codec licences jSquash leaves out: libavif, libaom plus the AOM patent licence, libjxl.
- Pin exact versions, and run a licence check in CI that fails on anything outside the allowed list (plus OFL for fonts, 0BSD if Q4 is yes).
- Load heavy WASM only when the tool is opened: AVIF 1.1 MB, qpdf 443 KB, pdf.js worker 378 KB, zxing 411 KB.
- CSP needs `'wasm-unsafe-eval'` for WASM. No `'unsafe-eval'`.

## Sources

- npm registry metadata and package files for every package named above (`https://registry.npmjs.org/<name>`), fetched 2026-12-05.
- caniuse: [HEIF/HEIC](https://caniuse.com/heic), [HEVC](https://caniuse.com/hevc)
- [CVE-2025-48175 (OSV)](https://osv.dev/vulnerability/CVE-2025-48175), [CVE-2025-48174 (OSV)](https://osv.dev/vulnerability/CVE-2025-48174)
- [SheetJS CVE-2024-22363 advisory](https://cdn.sheetjs.com/advisories/CVE-2024-22363.html)
- [CVE-2024-4367 (pdf.js)](https://nvd.nist.gov/vuln/detail/CVE-2024-4367)
- [heic-rs](https://github.com/tbraun96/heic-rs), [heic-web](https://github.com/su-engineering/heic-web), [jSquash](https://github.com/jamsinclair/jSquash), [@cantoo/pdf-lib](https://github.com/cantoo-scribe/pdf-lib)
- Complex-script bugs: [pdfme/pdf-lib#10](https://github.com/pdfme/pdf-lib/issues/10), [fpdf2#365](https://github.com/py-pdf/fpdf2/issues/365), [PDFBOX-4802](https://issues.apache.org/jira/browse/PDFBOX-4802)
