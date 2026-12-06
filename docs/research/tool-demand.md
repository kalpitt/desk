# Tool demand: the 50 launch tools

Phase 0, research item 1. Written 5 Dec 2026.

## Bottom line

1. **Keep the category split** (PDF 14, Images 12, Text 8, Dev & data 8, Security 4, Converters & files 4). PDF and image demand is far larger than everything else, which the split already reflects.
2. **Add Sign PDF and Edit PDF (add text) to launch.** Sign is 19% of all Smallpdf activity; "pdf editor" is a 2.74M/month search in India.
3. **Do not launch Word ↔ PDF yet**, even though "pdf to word" (5M, India) and "word to pdf" (3.35M, India) are huge. A browser-only version with permissive libraries is unlikely to keep layouts intact. A bad converter breaks the "reliable" promise. Needs a feasibility spike first (open question 1).
4. **Compress image must offer a target size in KB** ("under 50 KB"). Indian exam and government forms demand exact sizes, and many sites now have a page for each size.
5. **Biggest demand we deliberately skip:** remove background (AI, excluded), video/MP3 converters (excluded), OCR (open question 2).

## How to read the numbers

- All volumes are **third-party estimates** from Semrush or Ahrefs public overview pages, read 5 Dec 2026. They are not Google data. Treat them as order-of-magnitude.
- Volumes are for **one country** (the country each page showed). India and US numbers are not comparable to each other.
- "Not verified" means we found no public volume; the tool is chosen because every major competitor offers it.
- Free overview pages show only the top 5 keywords per site, so many tools have no direct number.

## Evidence

### Usage shares (first-party)

| Source | Finding |
|---|---|
| Smallpdf internal analytics, May 2025 [1] | Compress 34% of activity, Sign 19%, PDF to Word 16% |
| iLovePDF, 15-year post [2] | 860M unique visitors a year, 20M+ daily users. No per-tool ranking published. |

### Search volume by keyword (estimates)

| Keyword | Volume/month | Country | Source |
|---|---|---|---|
| jpg to pdf | 7,480,000 | India | Semrush, ilovepdf.com, Oct 2026 [3] |
| pdf to word | 5,000,000 | India | [3] |
| pdf to jpg | 4,090,000 | India | [3] |
| merge pdf | 3,350,000 | India | Semrush, smallpdf.com, Oct 2026 [4] |
| word to pdf | 3,350,000 | India | [4] |
| pdf editor | 2,740,000 | India | Semrush, sejda.com, Oct 2026 [5] |
| compress pdf | 1,600,000 | India | Ahrefs, pdf24.org [6] |
| image to pdf | 896,000 | India | [6] |
| split pdf | 336,000 | India | [6] |
| remove background (excluded, AI) | 2,740,000 | India | Semrush, iloveimg.com, Oct 2026 [7] |
| resize image | 1,220,000 | India | [7] |
| photo compressor | 823,000 | India | [7] |
| compress image | 368,000 | India | [7] |
| webp to jpg | 201,000 | India | [7] |
| jpg compress | 193,000 | India | Ahrefs, iloveimg.com [8] |
| heic to jpg | 246,000 | US | Semrush, freeconvert.com, Oct 2026 [9] |
| webp to png | 201,000 | US | Semrush, cloudconvert.com, Oct 2026 [10] |
| qr code generator | 2,740,000 | US | Semrush, qr-code-generator.com, Oct 2026 [11] |
| password generator | 2,240,000 | US | Semrush, passwordsgenerator.net, Oct 2026 [12] |
| word counter | 1,000,000 | US | Semrush, wordcounter.net, Oct 2026 [13] |
| character counter | 201,000 | US | [13] |
| file compressor | 110,000 | US | [9] |
| json formatter | 74,000 | US | Semrush, jsonformatter.org, Oct 2026 [14] |
| diff | 60,500 | US | Semrush, diffchecker.com, Oct 2026 [15] |
| epoch converter | 27,100 | US | Semrush, epochconverter.com, Oct 2026 [16] |
| change case uppercase | 18,100 | US | Semrush, convertcase.net, Oct 2026 [17] |
| xml formatter | 14,800 | US | [14] |
| base64 | 165,000 | South Korea | Semrush, base64decode.org, Oct 2026 [18] |
| yaml to json | 2,400 | US | Semrush, it-tools.tech, Oct 2026 [19] |

### Site traffic (estimates, Semrush, Oct 2026)

ilovepdf.com 303M visits [3], freeconvert.com 51M [9], smallpdf.com 47M [4], iloveimg.com 40M [7], cloudconvert.com 35M [10], sejda.com 25M [5], pdf24.org 22M [20], base64decode.org 15M [18], wordcounter.net 13M [13], jsonformatter.org 2.6M [14], it-tools.tech 0.18M [19].

What this says: PDF sites are 10–100x bigger than text or developer sites. India is the largest country for ilovepdf.com (18%), smallpdf.com (20%) and iloveimg.com (12%) [3][4][7]. Developer tools have small volumes but loyal repeat users, and they are cheap to build safely.

## The proposed 50

**Decided list:** [LAUNCH-50.md](../LAUNCH-50.md) (6 Dec 2026). This report is the research it started from.

Confidence: **High** = direct volume or usage data above. **Medium** = related keyword data or on every competitor. **Low** = competitor menus only.

### PDF (14)

| # | Tool | Confidence | Must do well |
|---|---|---|---|
| 1 | Merge PDF | High | Drag to reorder with page thumbnails; keep bookmarks and links; handle 100+ files without freezing |
| 2 | Compress PDF | High | Output is actually smaller (never bigger: return original and say so); text stays selectable; show before/after size |
| 3 | Split PDF | High | Split by ranges, every N pages, or pick pages; ZIP download for many parts |
| 4 | JPG to PDF (images to PDF) | High | Many images, reorder, page size A4/Letter/fit, margins, orientation; HEIC and WebP input |
| 5 | PDF to JPG | High | Choose DPI; all pages or selected; ZIP download; PNG option |
| 6 | Sign PDF | High | Draw, type or upload a signature; place and resize it; say plainly it is not a certified e-signature |
| 7 | Edit PDF (add text and shapes) | High | Add text, whiteout, lines, boxes; Hindi and ₹ render; do not claim to edit existing text |
| 8 | Organize pages (reorder, delete) | Medium | Thumbnail grid, drag to reorder, multi-select delete, undo |
| 9 | Rotate PDF | Medium | Rotate one page or all; rotation is saved, not just shown |
| 10 | Add page numbers | Medium | Position, start number, skip first page, font that supports Hindi digits |
| 11 | Add watermark | Medium | Text or image, opacity, position, tiled; Hindi text works |
| 12 | Fill PDF form | Medium | Detect real form fields; option to flatten so values cannot be changed |
| 13 | PDF to text | Low | Keep reading order and line breaks; Hindi text extracts correctly; copy or .txt download |
| 14 | Crop PDF | Low | Visual crop box; apply to one or all pages |

### Images (12)

| # | Tool | Confidence | Must do well |
|---|---|---|---|
| 1 | Compress image | High | Quality slider **and** "target size in KB"; batch; show before/after; never upscale size |
| 2 | Resize image | High | By pixels, percent, or KB; keep aspect ratio; presets for passport photo and common form sizes |
| 3 | HEIC to JPG | High | Batch iPhone photos; keep orientation; option to strip location |
| 4 | WebP to JPG | High | Batch; transparent areas get a chosen background colour |
| 5 | WebP to PNG | High | Keep transparency |
| 6 | PNG to JPG | Medium | Background colour for transparency; quality setting |
| 7 | JPG to PNG | Medium | Lossless; batch |
| 8 | Crop image | Medium | Free and fixed ratios (1:1, 4:3, 16:9, passport); exact pixel input |
| 9 | Convert to WebP / AVIF | Medium | Show size saving; quality slider; fall back clearly if the browser cannot encode AVIF |
| 10 | Rotate and flip image | Low | Lossless where possible; fix wrong EXIF orientation |
| 11 | Add watermark to image | Low | Text or logo, opacity, position, batch |
| 12 | Blur or pixelate part of an image | Low | Manual box selection to hide faces, number plates, account numbers; blur cannot be reversed |

### Text (8)

| # | Tool | Confidence | Must do well |
|---|---|---|---|
| 1 | Word and character counter | High | Live counts: words, characters with and without spaces, sentences, paragraphs, reading time; correct for Hindi |
| 2 | Case converter | Medium | UPPER, lower, Title, Sentence, camelCase, snake_case; Unicode safe |
| 3 | Text compare (diff) | Medium | Side-by-side and inline; word-level highlights; large texts in a worker |
| 4 | Remove line breaks and extra spaces | Low | Keep paragraph breaks option; preview |
| 5 | Remove duplicate lines | Low | Case-sensitive toggle; keep first occurrence; show count removed |
| 6 | Sort lines | Low | A–Z, Z–A, numeric, natural, by length; locale-aware for Hindi |
| 7 | Find and replace | Low | Plain or regex with a time limit; match count; case toggle |
| 8 | Lorem ipsum generator | Low | Paragraphs, sentences, words; one-click copy |

### Developer and data (8)

| # | Tool | Confidence | Must do well |
|---|---|---|---|
| 1 | JSON formatter and validator | High | Clear error with line and column; format, minify, tree view; big files in a worker |
| 2 | Base64 encode/decode | High | Text and files; UTF-8 safe (Hindi round-trips); URL-safe variant |
| 3 | Unix timestamp converter | Medium | Seconds and milliseconds auto-detect; local time and UTC; IST shown |
| 4 | URL encode/decode | Low | Component vs full URL; UTF-8 safe |
| 5 | UUID generator | Low | v4 and v7; bulk; uses crypto.getRandomValues |
| 6 | JWT decoder | Low | Decode header and payload; show expiry in plain words; state that it does not verify the signature |
| 7 | CSV ↔ JSON converter | Low | Delimiter detection; quoted fields; header row toggle |
| 8 | Hash generator | Low | MD5, SHA-1, SHA-256, SHA-512 for text and files; compare with an expected hash |

### Security (4)

| # | Tool | Confidence | Must do well |
|---|---|---|---|
| 1 | Password generator | High | crypto.getRandomValues only; length and character sets; strength shown honestly |
| 2 | Protect PDF (add password) | Medium | AES-256; file opens in Acrobat, Chrome and Preview with the password |
| 3 | Unlock PDF (remove a password you know) | Medium | Needs the password; never claims to crack passwords |
| 4 | Remove photo metadata (EXIF and GPS) | Low | Show what was found (location, camera, date) before removing; batch; pixels unchanged |

### Converters and files (4)

| # | Tool | Confidence | Must do well |
|---|---|---|---|
| 1 | QR code generator | High | URL, text, Wi-Fi, contact card; PNG and SVG; scannable test passes; no expiring links |
| 2 | QR code scanner (from image) | Low | Read from an uploaded image or camera; show content before opening any link |
| 3 | Create ZIP | Medium | Many files and folders; shows total size; works for 1 GB+ without crashing |
| 4 | Extract ZIP | Medium | Zip-bomb limits; preview file list; download one file or all |

## Changes from the current plan

The brief fixed only the category counts, so this list is the first concrete version. Points that change the plan:

1. Sign PDF and Edit PDF are launch tools (data: Smallpdf 19% sign share; "pdf editor" 2.74M India).
2. Word ↔ PDF, Excel/PowerPoint ↔ PDF stay out of launch until proven feasible offline.
3. Compress image and Resize image need KB targets and form presets (strong India signal; no public volume found, so this is a qualitative call based on how many sites now build pages like "compress image to 20 KB").
4. Protect and Unlock PDF sit in Security, so the PDF category keeps room for Sign and Edit.

## Open questions for Kalpit

1. **Word ↔ PDF:** run a 1-day feasibility spike after Phase 1, or leave out until 100+? (Recommend: spike, ship only if layouts survive a test set.)
2. **OCR** (tesseract.js, Apache-2.0) is machine learning but not generative AI. Does "no AI tools at launch" cover it? (Recommend: treat as allowed, add in week 2.)
3. **Unit converter** (not a file tool, but very common) for the first weekly batch?

## Sources

All read 5 Dec 2026. Semrush and Ahrefs figures are their estimates.

1. Smallpdf, PDF statistics: https://smallpdf.com/pdf-statistics
2. iLovePDF, 15 years of iLovePDF: https://www.ilovepdf.com/blog/ilovepdf-15-years-anniversary-milestones
3. Semrush, ilovepdf.com overview: https://www.semrush.com/website/ilovepdf.com/overview/
4. Semrush, smallpdf.com overview: https://www.semrush.com/website/smallpdf.com/overview/
5. Semrush, sejda.com overview: https://www.semrush.com/website/sejda.com/overview/
6. Ahrefs, pdf24.org: https://ahrefstop.com/websites/pdf24.org
7. Semrush, iloveimg.com overview: https://www.semrush.com/website/iloveimg.com/overview/
8. Ahrefs, iloveimg.com: https://ahrefstop.com/websites/iloveimg.com
9. Semrush, freeconvert.com overview: https://www.semrush.com/website/freeconvert.com/overview/
10. Semrush, cloudconvert.com overview: https://www.semrush.com/website/cloudconvert.com/overview/
11. Semrush, qr-code-generator.com overview: https://www.semrush.com/website/qr-code-generator.com/overview/
12. Semrush, passwordsgenerator.net overview: https://www.semrush.com/website/passwordsgenerator.net/overview/
13. Semrush, wordcounter.net overview: https://www.semrush.com/website/wordcounter.net/overview/
14. Semrush, jsonformatter.org overview: https://www.semrush.com/website/jsonformatter.org/overview/
15. Semrush, diffchecker.com overview: https://www.semrush.com/website/diffchecker.com/overview/
16. Semrush, epochconverter.com overview: https://www.semrush.com/website/epochconverter.com/overview/
17. Semrush, convertcase.net overview: https://www.semrush.com/website/convertcase.net/overview/
18. Semrush, base64decode.org overview: https://www.semrush.com/website/base64decode.org/overview/
19. Semrush, it-tools.tech overview: https://www.semrush.com/website/it-tools.tech/overview/
20. Semrush, pdf24.org overview: https://www.semrush.com/website/pdf24.org/overview/
