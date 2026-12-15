# Wait screen: plan

Status: **being built.** PR 1 (ToolShell wait screen) merged in #43. PR 2: the test-count fact. Kalpit picked the design on 9 Dec 2026 (mockup: "Combined" in the Desk wait animation concepts canvas). This file says how to build it into ToolShell so every tool gets it with no tool code. Reviewed by Gemini 4 Neon on 9 Dec ([answer](../reviews/2026-12-09-neon-wait-screen.md)); the changes it led to are listed at the end.

## What the user sees

While a job runs, the busy stage of ToolShell shows four things:

1. **Pencil round the sheet.** A line is drawn round the edge of the white work area. All the way round = done. A small pencil sits at the tip of the line.
2. **Filling stamp.** The tool's own stamp word (`stamp` in `tool.ts`: MERGED, COMPRESSED...) is shown big and pale, centred, and fills with red ink from left to right as the job moves. It is a progress indicator only: when the job ends, the result stage and its existing stamp take over as today.
3. **Status line.** The existing screen-reader status, with "File 2 of 4" added when it is known (below).
4. **Rotating facts.** A big word or number with a highlighter stroke under it, then one short line. The fact changes every 6 s. Beside it: a round pause icon button (it becomes a play icon) and one dot button per fact. Each new job in the same visit starts on the next fact (a counter in memory, no storage).

## How it adapts to each tool

A tool adds nothing. Everything comes from data that already exists or is generated.

| Piece | Comes from | Per-tool work |
| --- | --- | --- |
| Stamp word | `ToolDefinition.stamp` (already required) | None |
| Stamp size | Container-relative CSS: `container-type: inline-size` on the busy stage, `font-size: clamp(1.75rem, 14cqi, 3.5rem)`, `white-space: nowrap`. A tool check caps `stamp` at one word of 12 letters or fewer | None |
| Status line | Existing `copy.working` / `copy.workingPct` | None |
| "File N of M" | Shown only when the input has more than one file **and** the worker passed a valid file index (below). Never guessed from the percent | None (optional for tools) |
| Facts | A shared list in `src/site/copy.ts`; the test count comes from a generated file (below) | None |
| Progress | `ctx.progress()`, already called by tools | Finer steps in 2 tools (below) |

### Facts

All wording lives in `copy.ts` (AGENTS.md rule 5). Every number is generated, never typed ("no fake numbers"). No fact uses a number that is not counted.

| Hero | Line | Source |
| --- | --- | --- |
| Your files | never leave this device. Your browser does all the work. | The privacy promise, enforced by the CSP and tests. Not a number, so it cannot read as a live counter |
| {n} tests | check {tool} in Chrome, Firefox and Safari before every release. | `n` = unique test cases in `tests/unit/<slug>.test.ts` and `tests/e2e/<slug>.spec.ts` (Playwright entries de-duplicated by file + title path, so one test run in 5 projects counts once). The browsers are named from `playwright.config.ts` engines, not counted |
| Built by AI | agents, then checked by tests before every release. | None |
| Kalpit | made Desk in Bengaluru to show AI-built tools can be trusted. | None |

"this device", never "this phone": `pointer: coarse` also matches tablets and touch laptops.

**Where `n` comes from.** Not from the build: `scripts/build.ts` stays a fast esbuild + HTML step with no test runners. A script, `scripts/facts.ts`, runs `vitest list --json` and `playwright test --list --reporter=json`, and writes `src/site/facts.json` (`{ "merge-pdf": { "tests": 18 } }`). The build only reads that file. A CI check (`scripts/checks/facts.ts`) runs the same count and fails if `facts.json` is out of date, so a tool PR that adds tests also updates the file. A tool missing from the file gets no test-count fact (the other three still show).

## When it shows

- **Jobs under 400 ms show no wait screen.** ToolShell waits 400 ms before it shows the busy stage. If the result comes first, it goes straight to the result. No minimum display time: a finished result is never held back for an animation.
- **Focus during those 400 ms.** Today `run()` sets `runBtn.disabled = true`, which would drop focus to the page body for 400 ms. Instead the button gets `aria-disabled="true"` and a "busy" look on the first frame after the press (the existing `running` guard already blocks a second run). Focus moves to Cancel only when the busy stage appears, and to the result heading when the result appears, as today.
- **Instant tools never see it.** Text and developer tools that update as you type (Word counter, Regex tester) have no busy stage.

## Progress has to be honest and smooth

Today some tools jump: Compress image reports once per file, so one big photo goes 0 to 100 in one step.

- **Never stuck, never finished early** (Kalpit, 15 Dec). Tools report progress in steps, so between steps the line, the red ink and the pencil creep on towards where the next step will probably land (judged from the size and timing of the steps so far), slowing down and never reaching it (`Creep` in `src/shell/wait.ts`). When the real step arrives the line eases the short rest of the way over 300 ms. It never goes back and never reaches the end before the job ends. The percent in the text is always the real one. The pencil also rocks on its tip while it writes.
- **No progress yet** (for example while WASM loads): the pencil draws a short dash that moves round the edge, with no percent. Until the first progress event the line under the stamp says "Working on it." (`copy.working`), with no percent, so a tool that never reports progress still reads as alive. With reduced motion there is no moving dash: the edge stays still.
- **File index.** `WorkerContext.progress(value, { file })` gets an optional second argument. `ToMain`'s progress message gains `file?: number`, which `runJob` checks (whole number, within the file count) before passing it on. The 100 ms throttle in `worker-host.ts` always lets a message through when `file` changes.
- **Finer steps** in tool code (separate PR per tool): Merge PDF reports per page copied and passes the file index. Compress image reports per encode attempt inside a file (the "to a size in KB" mode tries several qualities).

## How it is built

All in ToolShell, behind the same `data-stage="busy"` element.

- **Markup** (`src/site/tool-page.ts`): the busy stage gets an SVG frame (`aria-hidden`), the stamp word twice (pale and red), the status line and the facts block. All four facts are rendered into the HTML at build time, hidden; JavaScript only unhides one. No text is created with JavaScript.
- **Drawing** (`src/shell/wait.ts`, new, about 150 lines):
  - A `requestAnimationFrame` loop runs only while the shown value is catching up with the real one, or while the "no progress yet" dash moves. It stops as soon as they match, and starts again on the next progress message. It always stops on result, error or Cancel.
  - The line: SVG `rect` with `pathLength="1000"` (not 1, which can round badly in WebKit) and `stroke-dashoffset`.
  - The pencil: moved with `transform` only. Its position is worked out from the sheet's size, read by a `ResizeObserver` that ignores 0 x 0 sizes (while hidden) and is disconnected when the busy stage closes.
  - The red stamp word: `clip-path: inset(0 X% 0 0)`.
  - Values are set with `style.setProperty(...)` directly on each leaf element that uses them (`stroke-dashoffset` on the line, `transform` on the pencil, `clip-path` on the red word), never on the busy stage itself, so a change does not restyle everything inside it. The red word's text comes from `data-word` via CSS `content: attr(data-word)`, so the page text holds the word once.
- **CSP and Trusted Types rules for this code:**
  - Starting values go in `src/styles/site.css`, never in a `style=""` attribute in the HTML (blocked by `style-src 'self'`).
  - `wait.ts` may only use `textContent`, `hidden`, `dataset` and `style.setProperty`. No `innerHTML` (blocked by Trusted Types: our `desk` policy only creates script URLs).
- **Styles** (`src/styles/site.css`): existing tokens (`--stamp`, `--ink`, `--rule`, `--paper`), plus one new highlighter yellow behind ink text. No gradients, glows or shadows.
- **Cost:** about 3 KB of JS and 1 KB of CSS, gzipped. Between progress messages the main thread does nothing, so Cancel stays responsive on a slow phone.

## Accessibility

- The pencil, line and stamp are decoration: `aria-hidden="true"`. They are not used as the only sign of state, so their pale colours do not need 3:1 contrast (WCAG 1.4.11); the status text carries the state.
- The existing `<progress>` stays in the page, visually hidden, with the same value, so screen readers and the current tests keep working.
- The status line stays the only live region and still announces every 25% only. The fact is not announced (it would interrupt), but it is normal text a screen reader can reach.
- **Rotating facts meet WCAG 2.2.2 (Pause, Stop, Hide)** with a visible icon button (pause or play icon, named "Pause facts" / "Play facts"; no `aria-pressed`, since its name already changes), 44 x 44 px, ink icon with an `--ink-soft` ring (3:1 or more). Rotation also pauses while the pointer is over the facts or focus is inside them, and stops for good once the user picks a fact with a dot. The line and stamp are progress indicators tied to real progress, so 2.2.2 does not cover them.
- **Dots** are real `<button>`s with a 24 x 24 px hit area or more (WCAG 2.5.8), `aria-label="Fact 2 of 4"`, and `aria-current="true"` on the shown one. The shown dot is `--ink`, the others have an `--ink-soft` outline, which is over 3:1 on white (WCAG 1.4.11).
- The facts block is not a live region: a change of fact is never announced.
- **`prefers-reduced-motion: reduce`:** facts do not rotate on their own (they start paused; the dots and Play still work). The `requestAnimationFrame` loop never starts. `--p` is set straight from each progress message: no pencil, no easing, no moving dash, no highlighter sweep. The line and stamp still fill in steps.
- Colours: stamp red and ink on white pass 4.5:1. Highlighter yellow sits behind ink text; the text-on-yellow contrast is checked in the unit test.

## Tests

- **Unit:** the facts list (no `{placeholder}` left; the rotation timer pauses on Pause, hover, focus and a dot press; every tool's stamp is one word of 12 letters or fewer); the progress smoother and the creep (keeps moving between steps, slows down, never goes back, never reaches 1 before the job does, small moves instead of jumps); `runJob` rejects bad `file` values; text-on-highlighter contrast is at least 4.5:1.
- **CI check:** `scripts/checks/facts.ts` fails when `src/site/facts.json` does not match the counted tests.
- **Browser** (`tests/e2e/shell.spec.ts`, using the test-only Test echo tool, with its slow mode kept well over 400 ms):
  - a slow job shows the frame, the stamp word and a fact, and still announces 25% steps;
  - the fact changes after 6 s; Pause stops it (and then says Play); a dot shows its fact and stops rotation; Tab reaches Pause, the dots and Cancel;
  - a job under 400 ms never shows the busy stage, and focus never lands on `<body>`;
  - focus is on Run during the first 400 ms, then on Cancel;
  - Cancel still works and stops the loop; the two existing tests that expect Cancel at once ("Cancel stops the job at once", "a runaway job is stopped by the time limit") wait for the busy stage first;
  - with reduced motion emulated: `getAnimations()` is empty **and** `--p` does not change between progress messages (no loop running);
  - the stamp word does not overflow at 320 px wide, for the longest stamp of any tool;
  - `expectClean()`: no CSP errors, no console errors, no outside requests.
- Phone screenshot in the PR at 320 px and 390 px wide.

## Pull requests, in order

1. **ToolShell wait screen** (`tool-page.ts`, `mount.ts`, `runner.ts`, `worker-host.ts`, `types.ts`, new `wait.ts`, `site.css`, `copy.ts`, tests). Facts without the test count for now.
2. **Test count fact**: `scripts/facts.ts`, `src/site/facts.json`, `scripts/checks/facts.ts`, a CI step, and `tool-page.ts` reading the file (so `scripts/build.ts` does not change). The check and the CI step are protected, so **Kalpit approves this PR**.
3. **Finer progress** in Merge PDF, then Compress image, one PR each.

Each PR has its own preview link to try on a phone before merge.

## Neon review, 9 Dec: what changed

| # | Neon finding | Taken? | Change |
| --- | --- | --- | --- |
| 1 | Test and browser counts overcount | Yes | Unique tests only; browsers named, not counted |
| 2 | "this phone" is wrong on tablets | Yes | Always "this device" |
| 3, 5 | Rotating facts and dot buttons fail WCAG 2.2.2, 2.5.8, 1.4.11 | Partly | Kalpit chose to keep rotation (9 Dec). Fixed with a visible Pause/Play button, pause on hover and focus, 24 px dot buttons with labels, `--ink-soft` dots, no rotation with reduced motion |
| 4 | 400 ms delay drops focus | Yes | `aria-disabled` on Run, focus moves only when a stage shows |
| 6 | Reduced-motion test misses the JS loop | Yes | No loop at all with reduced motion; test checks `--p` too |
| 7 | 60 fps repaints on slow phones | Yes | Loop stops when caught up; `--p` on leaves; `pathLength="1000"` |
| 8 | Test runners inside the build | Yes | Separate script writes `facts.json`; CI checks it |
| 9 | Long stamps overflow at 320 px | Yes | Container-relative size, `nowrap`, 12-letter cap |
| 10 | "File N of M" and "Starting" can mislead | Yes | Only with a real file index; "Working on it." until the first progress event |
| 11 | CSP and Trusted Types traps | Yes | Written down as rules above |
| 12 | Busy stamp choreographed into result stamp | Yes | Busy stamp is a progress indicator only |
| Q1 | "0 uploads" reads like a live counter | Yes | Hero is "Your files" (no number) |
| Q2 | 400 ms, no minimum time | Yes | As planned |
| Q4 | Run press feels slow while files are read | Yes | Busy look on Run on the first frame |
