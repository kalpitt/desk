# How Desk is built

Plain static pages, built by our own small script. No framework, few dependencies, so there is less to audit.

## The pieces

| Path | What it does |
| --- | --- |
| `scripts/build.ts` | Builds `dist/`: renders every page to HTML, bundles JavaScript and CSS with esbuild, copies fonts and licence texts, writes `sitemap.xml` |
| `scripts/tools.ts` | Finds every tool in `src/tools/` and checks its definition (slug, stamp, limits, page text) |
| `src/shell/` | **ToolShell**: the one tool frame (AGENTS.md rule 5). Validation, worker runner, Cancel, time limit, results, downloads |
| `src/site/` | Page layout, the static half of ToolShell (`tool-page.ts`), other pages, and **all shared wording** (`copy.ts`). `facts.json`: each tool's test count for the wait screen, written by `scripts/facts.ts` |
| `src/site/forms.ts` | Pages for one limit on an exam or job form ("photo under 20 KB") and their hub, `/exam-forms`. Each links to a tool with its options set by the address (`src/shell/preset.ts`). Only plain facts, or sizes checked on the exam's official notice and cited with the date (`source`) |
| `src/app/` | Installable apps: `app.ts` (on every page: install offer, starts the service worker in installed apps), `sw.ts` (the service worker, built to `/sw.js`) |
| `scripts/apps.ts`, `src/site/apps.ts` | App manifests (`/apps/<app>.webmanifest`), app names, the offline page and each app's list of files to save. `scripts/icons.ts` draws the icons into `public/icons/` |
| `src/styles/` | The Paper desk styles and self-hosted fonts |
| `src/tools/<slug>/` | One folder per tool: `tool.ts` (data) and `worker.ts` (processing) |
| `src/tools/_test-echo/`, `_test-live/` | Test-only tools used to test ToolShell (file tools and live text tools). Built only with `DESK_TEST_TOOLS=1`, never shipped |
| `public/` | Copied as is: `_headers` (CSP and security headers), `robots.txt`, icons |
| `wrangler.jsonc` | Cloudflare Workers Static Assets, assets only, no routes. Env `preview` is a separate Worker, `desk-preview`, for preview links (`.github/workflows/preview.yml`): develop and each PR get their own workers.dev link |
| `licenses/` | `notes.json` (what each shipped package is for), `manifest.json` (files shipped as they are under `/vendor/`, such as LGPL WASM builds) and `texts/` (licence texts for packages that ship none) |
| `tests/unit/` | Vitest unit tests |
| `tests/e2e/` | Playwright tests against `wrangler dev`, so the real headers apply. Each tool's own test runs in Chromium, Firefox and WebKit; the shared pages in Chromium only; a few on a phone and with little memory |
| `tests/fixtures/hostile.ts` | Made-up broken and hostile files: empty, truncated, locked, renamed, 50,000 x 50,000 PNG, ZIP bomb, ReDoS strings, Hindi and ₹ text |

## How a tool page works

1. The build renders the page from the tool's `tool.ts`: heading, drop zone, options, limits, how-to, questions. Search engines see real HTML.
2. The page loads a small script: the tool's data plus ToolShell. Heavy libraries are only in the worker.
3. When the user presses the button, ToolShell checks the files (count, 0 bytes, size, and real type from the first bytes, never the name).
4. ToolShell starts a fresh Web Worker for the job. Cancel and the time limit both terminate the worker at once.
5. The worker returns files, text or numbers. ToolShell shows the stamp, sizes and download links. Errors come back as codes; ToolShell words them (`src/site/copy.ts`).

## From the home page to a tool

A file dropped on the home page filters the tool cards (`src/site/home.ts`). A plain click on a card then hands the files to that tool, so nobody chooses them twice (`src/shell/handoff.ts`): opening a tool is a full page load, which drops every file in memory, so the home page puts the files in IndexedDB on the device and opens `/<tool>#from-home`. The tool page sees the mark, removes it from the address, takes the files and deletes them in one transaction, then adds them like any chosen file (and checks them at once). A text tool without a file option gets a text file's text in its box. Files are stored only on that click; a record not taken within two minutes is deleted by the next home page load or hand-off, and pages without the mark never open the database. WebKit refuses files in IndexedDB in private windows, so there their bytes are stored instead (up to 256 MB in all). If storage still fails, the tool page says to choose the file again. Clicks with a modifier key open a new tab without the files.

## When a tool has files

The drop zone, the limits line and the file list sit in one wrapper, `[data-intake]`. Once files are chosen, `renderIntake()` in `src/shell/mount.ts` turns it into a small file card, so the options and the button come right under the title. The whole card takes dropped files. A page opened from the home page with files shows a waiting card from its first frame: `src/shell/handoff-mark.ts`, the only plain (not module) script, runs above the drop zone before it is drawn and marks the page, so the empty drop zone never shows first. Why, and every case looked at: [design/file-loaded.md](design/file-loaded.md).

## Apps

Each tool can be installed as its own app (name, icon and window, scope `/<tool>`), and Desk as one app with every tool (scope `/`). Every page links its app's manifest: the home, category and privacy pages Desk's, a tool page its own.

- **Install offer.** After a tool has worked once (`desk:used` from ToolShell; a generator's own first result does not count), a sheet slides up on a phone, or a panel appears in the corner of a computer screen. It offers the browser's install prompt (Chrome, Edge); iPhone, iPad and Safari on a Mac get numbered steps instead; browsers inside Instagram, Facebook and LinkedIn get "open this page in Chrome or Safari". "Not now" or the close button keeps it away for that tool for 30 days (`localStorage`, key `desk-install-later:<tool>`, stated on the privacy page). Elsewhere, and in an installed app, nothing shows. Chrome may not offer a tool's app once the Desk app is installed, because the Desk app's scope covers it; the offer just stays hidden then.
- **In a tab, not installed.** After a tool page loads (and the browser is idle, online, and not asking to save data), `saveQuietly` in `src/app/app.ts` starts the service worker and saves that tool, the same as an installed app. So a tool opened once keeps working if the connection drops, even after a reload. The privacy page says so. If a run fails with no connection anyway, the error says the tool is not saved yet.
- **Without internet.** The service worker starts on a tool page in a tab (above), on the browser's `appinstalled` event, and whenever a page opens in an app window. It then saves that app's files, and the first time says so ("now works without internet"): its pages plus every script, worker, WebAssembly file and font they name, found by `scripts/apps.ts` at build time by following file names from page to file. The Desk app saves its home, category and privacy pages, and each tool when it is first opened in it. Pages come from the network while it answers within four seconds, else from the device; code comes from the device. A page that is not saved shows `/offline` with no internet.
- **Updates.** Each build has its own cache, named after a hash of every saved file. A new service worker fills its cache with everything the old one had saved before it takes over, then deletes the old cache. Pages and code always come from the same build.
- **Your files are never saved.** The service worker stores only the files on its build-time list, fetched with GET from this site. `tests/e2e/apps.spec.ts` checks the stored list after a run.
- **Open with.** A tool app that takes PDFs, pictures or ZIP files lists those types in its manifest (`file_handlers`), so Chrome and Edge on computers add it to the system's "Open with" menu once it is installed. The browser asks the user once, then passes the files to `window.launchQueue`; `src/shell/launch.ts` hands them to ToolShell like files chosen on the page. Tools that take any file (Create ZIP) or typed text are left out.
- **Icons.** Grid paper with the tool's words in a red stamp. After adding a tool, add its name to `APP_LABELS` in `src/site/apps.ts` and run `node scripts/icons.ts` (needs Playwright's Chromium); `tests/unit/apps.test.ts` fails while an icon is missing or out of date.

## Adding a tool

1. Make `src/tools/<slug>/tool.ts` exporting a `ToolDefinition` (see `src/shell/types.ts`). The folder name must equal the slug.
2. Make `src/tools/<slug>/worker.ts` that calls `defineWorker(async (input, options, ctx) => result)`.
   - Throw `new ToolError('damaged', fileIndex)`, `'locked'`, `'too-complex'` and so on. Never write your own error text.
   - Call `ctx.progress(0..1)` on long jobs.
   - Check sizes before allocating (pixel counts, page counts, ZIP entry sizes). Return `notice: 'not-smaller'` and the original file when output would be bigger.
   - Output files: give `ext` (for example `pdf`) and `from` (index of the chosen file it was made from), never a name. ToolShell names every download (`src/shell/names.ts`): `report.pdf` becomes `report-compressed-by-desk.pdf` (the stamp word, lower case); typed text and the ZIP become `compressed-by-desk.txt` / `.zip`. The one exception: files taken out of a ZIP keep their own names, through `name` (Extract ZIP). `from: -1` means made from all the chosen files (a plain name), and `folder: true` names the file after the top folder of the chosen file's path (Create ZIP).
   - Picking an area on the picture (Crop image): option type `region` shows the first chosen file with a box over it (`src/shell/region.ts`: drag, corners, arrow keys, four pixel boxes; `ratio` links a select of "free" or "W:H" values). The worker gets "x,y,w,h,W,H" in upright pixels (W and H: the size of the picture the box was drawn on), or "" for the whole picture; `parseRegion` reads it back scaled to the decoded picture, `regionFractions` as shares of it. `source: 'preview'` draws the box on a large preview of page 1 instead (Crop PDF): `bigPreview` in `src/shell/previews.ts` asks the tool's preview handler for one with `size` (a JPEG up to 1,600 pixels from `previewPdf`).
   - Very large work (Create ZIP): `input.lazy` hands the worker `{ kind: 'blobs' }` (each chosen file as a Blob with its path), so nothing is read into memory on the page; the worker reads in pieces and returns `OutputFile.blob`, which the browser can keep on disk. `accepts: ['any']` skips the type check, `allowEmpty` keeps empty files and `folders` adds a folder picker and folder drops (`src/shell/folders.ts`).
   - Camera (QR code scanner): `input.camera` adds "Use the camera" (`src/shell/camera.ts`). A few frames a second go to the tool's worker as ImageData; its FrameHandler (defineWorker's fifth argument) answers yes or no. The first yes frame becomes the chosen file (`camera.png`) and the normal run starts; the camera stops then, on Stop, when the page is hidden, and after two minutes. Only `/qr-code-scanner` allows the camera in `public/_headers` (checked in `tests/unit/release-claims.test.ts`).
   - PNG, JPEG and WebP results get a small preview under their download link (never SVG, which could carry script).
   - Tools that give one file back per file in: set `before` on each output file (its original size) so ToolShell shows the saving. More than one output file gets a "Download all as ZIP" button.
   - Options: a number option with `slider: true` is a slider; `showIf: { option, value }` shows an option only while a select has that value.
   - Links can open a tool with options already set: `/compress-image?mode=size&targetKb=20` (`src/shell/preset.ts`). ToolShell takes only select, number and checkbox options from the address, and only values the option allows (a listed choice; a number in range and on a step; `1` or `0`). Typed text never comes from the address. Build such links with `presetHref`, which fails the build on a value the tool would ignore.
   - Text tools: return `text` (ToolShell adds Copy and Download, named by ToolShell, see `src/shell/names.ts`; `textExt` sets the extension, default `txt`) and/or `metrics`. Set `input.live: true` to run as the user types or changes an option (200 ms after they stop): the result shows under the text box, with no run button, stamp or busy stage. Each live run is still a fresh worker with the time limit, and a newer run cancels the older one.
   - Comparisons: return `diff: { parts, layout }` (parts are `same`, `added` or `removed` text; layout `inline` or `side-by-side`). ToolShell marks them with `<del>` and `<ins>`, using text only, never HTML. Notice `identical` says the texts are the same.
   - Arranging pages (Organize PDF pages): option type `pages` shows every page of the first chosen file in a grid (`src/shell/pagegrid.ts`: drag, tick and Move or Delete buttons, Undo). The worker draws the pages with a `ThumbsHandler`, defineWorker's third argument (`thumbsPdf`), through `pageThumbs` in `src/shell/previews.ts`. The value is the new order, such as "3,1,2", or "" when unchanged; `parseOrder` reads it. `mergePdfs` takes `pages` per file, so links and bookmarks follow their pages and deleted pages leave nothing behind.
   - Signatures (Sign PDF): option type `signature` (`src/shell/signature.ts`: draw on a pad, type in the Kalam handwriting font from `signature-fonts.ts`, or a picture with its light background made clear). The worker gets an OptionImage PNG cut to the ink, or null. A page area picker can draw a chosen page (`page`: a number option's id) and start with a smaller box (`initial`).
   - Filling forms (Fill PDF form): option type `form` lists the fields of the first chosen file (`src/shell/formfields.ts`), read by a `FieldsHandler`, defineWorker's fourth argument, through `readFields` in `src/shell/previews.ts`. The value is JSON of the changed fields.
   - Marks on pages (Annotate PDF): option type `marks` (`src/shell/marks.ts`) is an editor over a chosen page, drawn like a page area picker (`page`: a number option's id). Text, white boxes, boxes and lines are dragged, resized and moved by keyboard; marks on other pages are kept. The value is JSON in fractions of the page as seen; `parseMarks` reads and cleans it. The worker writes Latin text, digits and ₹ as real text in IBM Plex Sans and Noto Sans Devanagari, and text that needs joined letters (Hindi words) as a picture drawn by the browser.
   - Generators take no input (`input: { kind: 'none' }`, UUID and Password generators): they run like live tools when the page opens and on every option change, and the action button runs them again. The job gets `{ kind: 'none' }`.
   - A live text tool can also take one file of any type (`input.file: { maxFileBytes }`): ToolShell adds "Or choose a file", and the job gets `{ kind: 'files' }` with that file instead of text. With `lazy: true` (Hash generator) the page never reads the file: the job gets `{ kind: 'blobs' }` and the worker reads it in 4 MB pieces. Clearing the file or typing cancels the job.
   - A `text` option is a box the user types in (a search term, a pattern), cut at `maxChars`. With `multiline: true` it is a large box under the main text box, for tools that need two texts.
   - Optional: set `input.reorder: true` when file order matters (ToolShell adds drag and Up/Down buttons), `input.minFiles` when a run needs several files, and `preview: true` with a second handler, `defineWorker(run, preview)`, that returns a small image and page count for one file. ToolShell previews one file at a time, with a 15-second limit each, pauses previews while a job runs, and drops any answer that is not a small PNG, JPEG or WebP.
3. Add tests that check real outcomes (AGENTS.md rule 2) and feed every file from `hostileFiles()` to the worker. Then run `node scripts/facts.ts` and commit `src/site/facts.json`: the wait screen shows the tool's test count from it, and CI (`scripts/checks/facts.ts`) fails when it is out of date.
4. Licences. `npm run build` then `node scripts/checks/licenses.ts` tells you what is missing.
   - Every package that ends up in `dist/` needs a line in `licenses/notes.json` (what it does, in plain words), including dependencies of dependencies that esbuild bundles. You don't need to add them to `package.json`.
   - The licence text comes from the package's own licence files, plus any in the folders of files we ship (for example `pdfjs-dist/wasm/LICENSE_*`). A package without one: copy its licence text from its source repository into `licenses/texts/<name>.txt` (`@scope/pkg` becomes `scope__pkg.txt`).
   - WASM and font files: `import url from 'pkg/file.wasm'` ships the file unchanged under `/assets/` and gives its URL. Pass that URL to the library (`locateFile`, `wasmUrl` and so on), so nothing loads from a CDN. In unit tests the same import gives the file's path on disk.
   - Libraries' Node-only code paths (`require('fs')` and so on) are replaced with an empty module in the browser build. Our own code may not import Node modules.
   - LGPL: never import it. List each file in `licenses/manifest.json` (`name`, `version`, `licence`, `use`, `licenceFile` with the full LGPL text, `sourceUrl`, `source` path in `node_modules`, `shipped` path under `vendor/`, `sha256`), keep the package in `package.json` dependencies, and load the file from `/vendor/...` at run time.
   - Never ship pdf.js's `standard_fonts/Liberation*` files (GPL-based); the Foxit ones are fine.
   - Turn off a library's own extra workers made from `blob:` URLs (pica `features`, zip.js `useWebWorkers: false`): the CSP allows workers from `/assets/` only, and your tool already runs in a worker.
   - Made-up test files that only your tool needs: generate them in your own test files. `tests/fixtures/` holds the shared hostile files and needs Kalpit's review.
5. Add the tool's app name and icon words to `APP_LABELS` in `src/site/apps.ts`, then run `node scripts/icons.ts` and commit `public/icons/`.
6. Do not add layout, buttons or wording inside the tool. If ToolShell is missing something, change ToolShell in its own PR.

## Security choices

- The CSP allows scripts only from this site plus `https://static.cloudflareinsights.com` (Cloudflare Web Analytics, added to each page by Cloudflare's automatic setup, reporting to this site's `/cdn-cgi/rum`), WebAssembly compiled from this site's files (`'wasm-unsafe-eval'`, which does not allow `eval`), no inline scripts or styles, and Trusted Types with a single policy, `desk`, that only lets ToolShell start workers from `/assets/`.
- File names and contents are only ever put on the page with `textContent`, never `innerHTML`.
- Error text from inside a worker is never shown or sent, only an error code.
