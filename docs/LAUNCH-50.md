# Launch 50

The decided list of tools for launch. Decided by Kalpit on 6 Dec 2026 (decisions 4, 5, 8, 9 in [CHECKLIST.md](CHECKLIST.md)), starting from the research list in [research/tool-demand.md](research/tool-demand.md). Change it only with Kalpit's OK.

| Category | Tools |
| --- | --- |
| PDF | 14 |
| Images | 11 |
| Text | 7 |
| Developer & data | 9 |
| Security | 4 |
| Converters & files | 5 |
| **Total** | **50** |

Changes from the research list: Edit PDF is named Annotate PDF; HEIC to JPG is out; AVIF output waits for our own libavif 1.3+ build; Lorem ipsum is out; Unit converter and Regex tester are in. Remove line breaks stays as the 50th tool, since HEIC left a slot (Kalpit, 6 Dec).

**Not at launch:** HEIC (LGPL is allowed as a separate file since 8 Dec, so HEIC can come back after launch, for example with libheif WASM; not built yet), AVIF output (until we build libavif 1.3+), OCR (after launch; counts as not AI), Word ↔ PDF and other Office ↔ PDF (not until 100+ tools). Never: India finance calculators, audio/video, AI tools at launch.

Confidence: **High** = direct volume or usage data. **Medium** = related keyword data or on every competitor. **Low** = competitor menus only.

### PDF (14)

| # | Tool | Confidence | Must do well |
|---|---|---|---|
| 1 | Merge PDF | High | Drag to reorder with page thumbnails; keep bookmarks and links; handle 100+ files without freezing |
| 2 | Compress PDF | High | Output is actually smaller (never bigger: return original and say so); text stays selectable; show before/after size |
| 3 | Split PDF | High | Split by ranges, every N pages, or pick pages; ZIP download for many parts |
| 4 | JPG to PDF (images to PDF) | High | Many images, reorder, page size A4/Letter/fit, margins, orientation; WebP input (no HEIC at launch) |
| 5 | PDF to JPG | High | Choose DPI; all pages or selected; ZIP download; PNG option |
| 6 | Sign PDF | High | Draw, type or upload a signature; place and resize it; say plainly it is not a certified e-signature |
| 7 | Annotate PDF (add text and shapes) | High | Add text, whiteout, lines, boxes; Hindi and ₹ render; never claims to edit existing text |
| 8 | Organize pages (reorder, delete) | Medium | Thumbnail grid, drag to reorder, multi-select delete, undo |
| 9 | Rotate PDF | Medium | Rotate one page or all; rotation is saved, not just shown |
| 10 | Add page numbers | Medium | Position, start number, skip first page, font that supports Hindi digits |
| 11 | Add watermark | Medium | Text or image, opacity, position, tiled; Hindi text works |
| 12 | Fill PDF form | Medium | Detect real form fields; option to flatten so values cannot be changed |
| 13 | PDF to text | Low | Keep reading order and line breaks; Hindi text extracts correctly; copy or .txt download |
| 14 | Crop PDF | Low | Visual crop box; apply to one or all pages |

### Images (11)

| # | Tool | Confidence | Must do well |
|---|---|---|---|
| 1 | Compress image | High | Quality slider **and** "target size in KB"; batch; show before/after; never upscale size |
| 2 | Resize image | High | By pixels, percent, or KB; keep aspect ratio; presets for passport photo and common form sizes |
| 3 | WebP to JPG | High | Batch; transparent areas get a chosen background colour |
| 4 | WebP to PNG | High | Keep transparency |
| 5 | PNG to JPG | Medium | Background colour for transparency; quality setting |
| 6 | JPG to PNG | Medium | Lossless; batch |
| 7 | Crop image | Medium | Free and fixed ratios (1:1, 4:3, 16:9, passport); exact pixel input |
| 8 | Convert to WebP | Medium | Show size saving; quality slider. AVIF output waits until we build libavif 1.3+ (decision 5) |
| 9 | Rotate and flip image | Low | Lossless where possible; fix wrong EXIF orientation |
| 10 | Add watermark to image | Low | Text or logo, opacity, position, batch |
| 11 | Blur or pixelate part of an image | Low | Manual box selection to hide faces, number plates, account numbers; blur cannot be reversed |

### Text (7)

| # | Tool | Confidence | Must do well |
|---|---|---|---|
| 1 | Word and character counter | High | Live counts: words, characters with and without spaces, sentences, paragraphs, reading time; correct for Hindi |
| 2 | Case converter | Medium | UPPER, lower, Title, Sentence, camelCase, snake_case; Unicode safe |
| 3 | Text compare (diff) | Medium | Side-by-side and inline; word-level highlights; large texts in a worker |
| 4 | Remove line breaks and extra spaces | Low | Keep paragraph breaks option; preview. Kept as the 50th tool (Kalpit, 6 Dec) |
| 5 | Remove duplicate lines | Low | Case-sensitive toggle; keep first occurrence; show count removed |
| 6 | Sort lines | Low | A–Z, Z–A, numeric, natural, by length; locale-aware for Hindi |
| 7 | Find and replace | Low | Plain or regex with a time limit; match count; case toggle |

### Developer and data (9)

| # | Tool | Confidence | Must do well |
|---|---|---|---|
| 1 | JSON formatter and validator | High | Clear error with line and column; format, minify, tree view; big files in a worker |
| 2 | Base64 encode/decode | High | Text and files; UTF-8 safe (Hindi round-trips); URL-safe variant |
| 3 | Unix timestamp converter | Medium | Seconds and milliseconds auto-detect; local time and UTC; IST shown |
| 4 | URL encode/decode | Low | Component vs full URL; UTF-8 safe |
| 5 | UUID generator | Low | v4 and v7; bulk; uses crypto.getRandomValues |
| 6 | JWT decoder | Low | Decode header and payload; show expiry in plain words; state that it does not verify the signature. Our own ~20 lines, no `jose` |
| 7 | CSV ↔ JSON converter | Low | Delimiter detection; quoted fields; header row toggle |
| 8 | Hash generator | Low | MD5, SHA-1, SHA-256, SHA-512 for text and files; compare with an expected hash |
| 9 | Regex tester | Medium | Live matches and groups; flags; runs in its own worker that is killed (`worker.terminate()`) after a hard time limit, so a bad pattern never freezes the tab |

### Security (4)

| # | Tool | Confidence | Must do well |
|---|---|---|---|
| 1 | Password generator | High | crypto.getRandomValues only; length and character sets; strength shown honestly |
| 2 | Protect PDF (add password) | Medium | AES-256; file opens in Acrobat, Chrome and Preview with the password |
| 3 | Unlock PDF (remove a password you know) | Medium | Needs the password; never claims to crack passwords |
| 4 | Remove photo metadata (EXIF and GPS) | Low | Show what was found (location, camera, date) before removing; batch; pixels unchanged |

### Converters and files (5)

| # | Tool | Confidence | Must do well |
|---|---|---|---|
| 1 | QR code generator | High | URL, text, Wi-Fi, contact card; PNG and SVG; scannable test passes; no expiring links |
| 2 | QR code scanner (from image) | Low | Read from an uploaded image or camera; show content before opening any link. Slug must be `qr-code-scanner`: only that page may use the camera (`public/_headers`) |
| 3 | Create ZIP | Medium | Many files and folders; shows total size; works for 1 GB+ without crashing |
| 4 | Extract ZIP | Medium | Zip-bomb limits; preview file list; download one file or all |
| 5 | Unit converter | Medium | Length, weight, temperature, area, volume, speed, data size; exact conversion tables with tests; no network |
