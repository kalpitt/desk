# Wait screen: plan

Status: **proposal, not built.** Kalpit picked the design on 9 Dec 2026 (mockup: "Combined" in the Desk wait animation concepts canvas). This file says how to build it into ToolShell so every tool gets it with no tool code. Gemini 4 Neon reviews it first ([review pack](../reviews/REVIEW-PACK-NEON-WAIT-SCREEN.md)).

## What the user sees

While a job runs, the busy stage of ToolShell shows four things:

1. **Pencil round the sheet.** A line is drawn round the edge of the white work area. All the way round = done. A small pencil sits at the tip of the line.
2. **Filling stamp.** The tool's own stamp word (`stamp` in `tool.ts`: MERGED, COMPRESSED...) is shown big and pale, and fills with red ink from left to right as the job moves. At the end it drops into place, as the finish stamp does today.
3. **Status line.** "File 2 of 4 · 45%" in monospace. This is the existing screen-reader status.
4. **One fact at a time.** A big word or number with a highlighter stroke under it, then one short line. Four dots show which fact is on screen.

Then the result stage appears as it does today.

## How it adapts to each tool

A tool adds nothing. Everything comes from data that already exists or is generated at build time.

| Piece | Comes from | Per-tool work |
| --- | --- | --- |
| Stamp word | `ToolDefinition.stamp` (already required) | None |
| Stamp size | Build sets a size class from the word's length (6 letters = 54px, 10 letters = about 36px) so it fits a 320px phone | None |
| Status line | Existing `copy.workingPct`, plus "File N of M" when the input is files | None |
| Facts | A shared list in `src/site/copy.ts`, with values filled in at build time (table below) | None |
| Progress | `ctx.progress()`, already called by tools | Better steps in 2 tools (below) |

### Facts

All wording lives in `copy.ts` (AGENTS.md rule 5). Every number is computed by the build from the repo, never typed by hand ("no fake numbers").

| Hero | Line | Source of the number |
| --- | --- | --- |
| 0 uploads | Your files stay on this phone (or "computer"). It all runs in your browser. | No number to compute: it restates the privacy promise, which CSP and tests already enforce |
| {n} tests | check {tool} in {b} browsers, phone included, before every release. | `n`: tests in `tests/unit/<slug>.test.ts` and `tests/e2e/<slug>.spec.ts`, counted with `vitest list --json` and `playwright test --list --reporter=json` (no regex). `b`: Playwright projects |
| AI-built | Agents wrote this tool. Tests and a second AI review check every change. | None |
| Kalpit | made Desk in Bengaluru, as proof that AI-built tools can be reliable. | None |

"phone" or "computer" is picked on the page from `matchMedia('(pointer: coarse)')`. Every tool already needs its own browser test to pass CI (`scripts/checks/tool-tests.ts`), so `n` is never 0.

## When it shows

- **Jobs under 400 ms show no wait screen.** ToolShell waits 400 ms before it shows the busy stage. If the result comes first, it goes straight to the result and its stamp. No flash, and no added delay.
- **Instant tools never see it.** Text and developer tools that update as you type (Word counter, Regex tester) have no busy stage.
- **Long jobs** (over 30 s, for example 100+ PDFs) keep rotating facts. One fact stays at least 6 s.

## Progress has to be honest and smooth

Today some tools jump: Compress image reports once per file, so one big photo goes 0 to 100 in one step.

- **Smoothing, not faking.** The display eases towards the last real value over 300 ms. It never goes past the real value.
- **No progress yet** (for example while WASM loads): the pencil draws a short dash that moves round the edge, so it looks alive without a fake number. The status line says "Starting" with no percent.
- **Finer steps** in tool code (separate PR per tool): Merge PDF reports per page copied, not per file. Compress image reports per encode attempt inside a file (the "to a size in KB" mode tries several qualities).
- `WorkerContext.progress` keeps its signature. An optional second argument, `{ file: index }`, lets "File N of M" be exact.

## How it is built

All in ToolShell, behind the same `data-stage="busy"` element.

- **Markup** (`src/site/tool-page.ts`): the busy stage gets an SVG frame (`aria-hidden`), the stamp word twice (pale and red), the status line and a facts block. The facts are rendered into the HTML at build time, so no text is created with JavaScript.
- **Drawing** (`src/shell/wait.ts`, new, about 150 lines): one `requestAnimationFrame` loop that runs only while the busy stage is visible and stops on result, error or Cancel.
  - The line uses an SVG `rect` with `pathLength="1"` and `stroke-dashoffset`, so it fits any sheet size.
  - The pencil's position is worked out from the sheet's size (`ResizeObserver`), and moved with `transform` only.
  - The red stamp word is clipped with `clip-path: inset(0 X% 0 0)`.
  - Values are set with `element.style.setProperty('--p', ...)`. This is the CSSOM, which our CSP allows (`style-src 'self'` blocks only style attributes in markup and `setAttribute('style')`).
- **Styles** (`src/styles/site.css`): uses existing tokens only (`--stamp`, `--ink`, `--rule`, `--paper`). One new token for the highlighter yellow, checked for contrast against ink text. No gradients, glows or shadows.
- **Cost:** about 3 KB of JS and 1 KB of CSS, gzipped. The heavy work is in the worker, so the main thread is free for the animation. The loop pauses on its own when the tab is hidden.

## Accessibility

- The pencil, line and stamp are decoration: `aria-hidden="true"`.
- The existing `<progress>` stays in the page, visually hidden, with the same value, so screen readers and the current tests keep working.
- The status line stays the only live region and still announces every 25% only. Facts are not announced (they would interrupt), but they are normal text a screen reader can reach.
- Focus stays on Cancel, as today.
- **Moving content that lasts over 5 s needs a pause (WCAG 2.2.2).** The fact dots are buttons: tapping one shows that fact and stops the rotation. The pencil is tied to real progress, so it counts as a progress indicator.
- **`prefers-reduced-motion: reduce`:** no pencil, no easing, no stamp drop, no highlighter sweep, and facts change without a fade. The line and the stamp fill still show progress.
- Colours: stamp red and ink on white already pass 4.5:1. The pale stamp word is decoration; the real status is the text line.

## Tests

- **Unit:** the facts builder (no `{placeholder}` left, numbers equal the counts from the test lists, every tool's stamp fits its size class); the progress smoother (never goes past the real value, reaches 1 at the end).
- **Browser** (`tests/e2e/shell.spec.ts`, using the test-only Test echo tool):
  - a slow job shows the frame, the stamp word and a fact, and still announces 25% steps;
  - a job under 400 ms never shows the busy stage;
  - Cancel still works and stops the loop;
  - with reduced motion emulated, no element is animated (`getAnimations()` is empty);
  - `expectClean()`: no CSP errors, no console errors, no outside requests.
- Phone screenshot in the PR at 360px wide, so the stamp word and facts are checked to fit.

## Pull requests, in order

1. **ToolShell wait screen** (`tool-page.ts`, `mount.ts`, new `wait.ts`, `site.css`, `copy.ts`, tests). Facts without the test count for now.
2. **Test count fact** in `scripts/build.ts`. This file is protected, so **Kalpit approves this PR**.
3. **Finer progress** in Merge PDF, then Compress image, one PR each.

Each PR has its own preview link to try on a phone before merge.

## Open questions for Neon

1. Is "0 uploads" an honest claim to show as a number, given it is the design (no upload code, CSP), not a live measurement?
2. Is the 400 ms threshold right, or should the wait screen also stay up a minimum time once shown, to avoid a half-drawn flash?
3. Do rotating facts plus the dot buttons meet WCAG 2.2.2, or is one fact per job safer?
4. Is anything here likely to hurt Core Web Vitals (INP while busy) on a low-end Android phone?
