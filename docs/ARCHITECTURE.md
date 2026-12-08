# How Desk is built

Plain static pages, built by our own small script. No framework, few dependencies, so there is less to audit.

## The pieces

| Path | What it does |
| --- | --- |
| `scripts/build.ts` | Builds `dist/`: renders every page to HTML, bundles JavaScript and CSS with esbuild, copies fonts and licence texts, writes `sitemap.xml` |
| `scripts/tools.ts` | Finds every tool in `src/tools/` and checks its definition (slug, stamp, limits, page text) |
| `src/shell/` | **ToolShell**: the one tool frame (AGENTS.md rule 5). Validation, worker runner, Cancel, time limit, results, downloads |
| `src/site/` | Page layout, the static half of ToolShell (`tool-page.ts`), other pages, and **all shared wording** (`copy.ts`) |
| `src/styles/` | The Paper desk styles and self-hosted fonts |
| `src/tools/<slug>/` | One folder per tool: `tool.ts` (data) and `worker.ts` (processing) |
| `src/tools/_test-echo/` | Test-only tool used to test ToolShell. Built only with `DESK_TEST_TOOLS=1`, never shipped |
| `public/` | Copied as is: `_headers` (CSP and security headers), `robots.txt`, icons |
| `wrangler.jsonc` | Cloudflare Workers Static Assets, assets only, no routes |
| `licenses/` | `notes.json` (what each shipped package is for) and `manifest.json` (shipped files that are not npm packages, such as WASM builds) |
| `tests/unit/` | Vitest unit tests |
| `tests/e2e/` | Playwright tests in Chromium, Firefox, WebKit, a phone and a low-memory run, against `wrangler dev` so the real headers apply |
| `tests/fixtures/hostile.ts` | Made-up broken and hostile files: empty, truncated, locked, renamed, 50,000 x 50,000 PNG, ZIP bomb, ReDoS strings, Hindi and ₹ text |

## How a tool page works

1. The build renders the page from the tool's `tool.ts`: heading, drop zone, options, limits, how-to, questions. Search engines see real HTML.
2. The page loads a small script: the tool's data plus ToolShell. Heavy libraries are only in the worker.
3. When the user presses the button, ToolShell checks the files (count, 0 bytes, size, and real type from the first bytes, never the name).
4. ToolShell starts a fresh Web Worker for the job. Cancel and the time limit both terminate the worker at once.
5. The worker returns files, text or numbers. ToolShell shows the stamp, sizes and download links. Errors come back as codes; ToolShell words them (`src/site/copy.ts`).

## Adding a tool

1. Make `src/tools/<slug>/tool.ts` exporting a `ToolDefinition` (see `src/shell/types.ts`). The folder name must equal the slug.
2. Make `src/tools/<slug>/worker.ts` that calls `defineWorker(async (input, options, ctx) => result)`.
   - Throw `new ToolError('damaged', fileIndex)`, `'locked'`, `'too-complex'` and so on. Never write your own error text.
   - Call `ctx.progress(0..1)` on long jobs.
   - Check sizes before allocating (pixel counts, page counts, ZIP entry sizes). Return `notice: 'not-smaller'` and the original file when output would be bigger.
   - Optional: set `input.reorder: true` when file order matters (ToolShell adds drag and Up/Down buttons), `input.minFiles` when a run needs several files, and `preview: true` with a second handler, `defineWorker(run, preview)`, that returns a small image and page count for one file. ToolShell previews one file at a time, with a 15-second limit each, pauses previews while a job runs, and drops any answer that is not a small PNG, JPEG or WebP.
3. Add tests that check real outcomes (AGENTS.md rule 2) and feed every file from `hostileFiles()` to the worker.
4. If the tool ships a new package, add it to `licenses/notes.json`. Its licence must be on the allowed list.
5. Do not add layout, buttons or wording inside the tool. If ToolShell is missing something, change ToolShell in its own PR.

## Security choices

- The CSP allows scripts only from this site (plus the Cloudflare Web Analytics counter), no inline scripts or styles, and Trusted Types with a single policy, `desk`, that only lets ToolShell start workers from `/assets/`.
- File names and contents are only ever put on the page with `textContent`, never `innerHTML`.
- Error text from inside a worker is never shown or sent, only an error code.
