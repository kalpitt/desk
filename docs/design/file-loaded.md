# When a tool has a file: the file comes first, then the work

Asked for by Kalpit on 14 Dec 2026, after opening Crop image from the home page: the page still said "Choose a file" in a big box, and the crop box was below the fold.

## The rule

The top of the tool shows what is true now. No file: the big drop zone, exactly as before. A file: a small file card, and the tool's options and button move up right under it.

## What changes (shared ToolShell only)

| Part | No file | One or more files |
| --- | --- | --- |
| Drop zone | Dashed box, "Choose a file", hint, "Runs on this device" | One slim line at the top of a file card: a tag ("1 file", "3 files") on the left, the chooser button on the right as a quiet text button |
| Chooser wording | Choose a file / Choose files / Choose a folder | Replace file (tools that take one) / Add more files (tools that take several) / Add a folder |
| Limits line | Shown | Hidden for tools that take one file. Kept at the bottom of the card for tools that take several |
| File rows | None | Inside the card, as today: thumbnail, name, size, Up, Down, Remove |
| Options and button | Below the drop zone | Directly below the card |

**The look** comes from the home page's file card (`src/site/home.ts`): white sheet, thin rule, small capital tag, quiet text button on the right. Nothing new is drawn.

**Files from the home page:** the wait screen's ink line traces the card's edge once (0.7 s) and stays, as on the home card. No words about where the file came from (Kalpit, 14 Dec: not needed). The line goes when the files change.

**While they are on their way** (usually well under a second): an empty card the size of a file card with one file, with the wait screen's moving dash round its edge. No words, no buttons, and the "Choose a picture to see it here" lines below are hidden too. So the page never asks for a file it is about to get, and nothing jumps when the file lands.

**Merge PDF with one file:** the card says "Add at least 1 more file.", and the chooser stays a dark main button, because adding is the next step.

## How

- `tool-page.ts`: the drop zone, the camera box, the limits line and the list go inside one wrapper, `[data-intake]`. The order in the page does not change, so the Tab order does not change.
- `mount.ts`: `renderFiles()` is the one place files change, so it also sets `data-filled` on the wrapper, the wording, the tag and the "add more" line.
- `site.css`: `[data-filled]` turns the drop zone into the slim line. The file input stays the same element, so it keeps focus.

## Problems looked for

| # | Case | Plan |
| --- | --- | --- |
| 1 | Last file removed, or Start again | An error about the removed file goes too. `data-filled` goes, the big drop zone is back. Focus goes to the chooser, as today |
| 2 | Focus after choosing | The same input keeps focus in both states. Its label changes, so a screen reader hears "Replace file" |
| 3 | Dropping a file on the small state | The whole card takes drops, not only the slim line. It lights up as the drop zone does |
| 4 | Dragging a row to reorder, inside a card that takes drops | Drags that start on this page are ignored by the card (`dragstart` / `dragend` flag) |
| 5 | Dragging a thumbnail: browsers hand it over as an image file, which would replace the real file with its thumbnail | Same flag, and thumbnails are not draggable on their own |
| 6 | Flash of "Choose a file" while files arrive from the home page | ToolShell only runs after the page is drawn, so a mark set by ToolShell came too late (Kalpit saw the empty page for a moment). A tiny plain script just above the drop zone, `src/shell/handoff-mark.ts`, runs before the drop zone is drawn and marks the page when the address has `#from-home`; CSS then draws the waiting card. ToolShell takes over (`data-settled`, `data-arriving`). If the files do not arrive, the big drop zone and the error show. CSS `:target` was tried first: browsers only apply it after the module scripts have run, so it did not help |
| 7 | Files from the home page the tool cannot use | Card plus the error, as today. Replace and Remove are right there |
| 8 | Merge PDF, one file | See above. No error until the button is pressed |
| 9 | Folders (Create ZIP) | Two quiet buttons: Add more files, Add a folder. They wrap on phones |
| 10 | Camera (QR code scanner) | "Use the camera" stays in the slim line. The camera view opens under it |
| 11 | Long names, 320 px phones | Names wrap anywhere. The line wraps. Checked at 320 px |
| 12 | Cancel or an error during a run | Files are still there, so the page returns to the small card |
| 13 | Text tools and generators | They have no drop zone. Nothing changes |
| 14 | Reduced motion | The ink line is drawn at once, not traced |
| 15 | No JavaScript, slow script | The page as built is the "no file" state. Opened from the home page with a slow script: the waiting card, until ToolShell runs |
| 16 | Many files (Create ZIP, 200 rows) | The list still grows as today. Not part of this change |
| 17 | A file chosen here while files are still arriving from the home page | Tools that take one file keep the newer choice. Tools that take several keep both |

## Tests

In `shell.spec.ts` and `handoff.spec.ts`: the empty state is the big box; a file makes it small and puts the options above where the drop zone used to end; wording for one and several files; Remove and Start again bring the big box back with focus on the chooser; a drop on the card works; a dragged thumbnail or row adds nothing; Merge PDF with one file; the home page note comes and goes; reduced motion; no sideways scroll at 320 px. Plus the whole existing suite.

## agy review (Gemini 4 Hydrogen), 14 Dec: what changed

Verdict: build with changes.

| # | Finding | Taken? | Change |
| --- | --- | --- | --- |
| 1 | A file picked while the hand-off is still loading gets overwritten | Yes | Case 17 |
| 2 | The ink line would be invisible with reduced motion | Yes | Drawn in full by default; only the tracing is an animation |
| 3 | Removing a bad file leaves its error behind | Yes | Remove clears the error |
| 4 | Page tiles and thumbnails could be dropped on the card | Yes | One flag for the whole page, thumbnails not draggable |
| 5 | Camera and folder buttons need the quiet look too; the camera replaces files already chosen | Partly | Quiet look added. The camera replacing files is how it already works, so it stays |
| 6 | Rows break at 320 px | Yes | Narrower minimum for the name. The Options box also no longer pushes 320 px phones sideways |
| 7 | The hidden file input drifts away from its button | Yes | Each input is tied to its own button |
| 8 | Double line under the last row; card narrower than the options | Yes | Last line dropped, card as wide as the options |
| 9 | Hiding limits hurts tools that take several files | Yes | Limits stay for those |

It also agreed with "Replace file" (replacing loses the crop box or marks, so the word should say so), with taking drops on the card only (a logo dropped near its own field must not become a main file), and with keeping Aspect ratio above the picture (changing it resets the box).
