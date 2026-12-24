---
name: Desk
description: A clean white sheet of paper on a grid-paper desk, with a rubber stamp when the job is done
---

# Desk: design

Read this before you change anything a visitor sees. It is the one home for how Desk looks. Colours and fonts have their real values in `src/styles/site.css` (`:root`); this file says what each one is for. How single screens behave: [wait screen](docs/design/wait-screen.md), [a tool with a file](docs/design/file-loaded.md). Wording rules stay in [AGENTS.md](AGENTS.md) ("Voice").

## House rules
<!-- Same block in every product's design file. Source: governance/design/house-rules.md in Kalpit's rules repo. Change it there first, then copy it here word for word. -->
Our own rules, learned from Apple, Google, Microsoft, IBM, Atlassian and Ant Design. Sizes are px on the web, dp on Android and pt on the Mac.

1. **This product's look comes first.** Follow the rest of this file. Never bring in another company's components, colours or style, unless this file names them as the base.
2. **Use the values that exist.** A new size, colour, corner or shadow needs a reason in the PR. If two places need it, add it to this file.
3. **Spacing comes from one scale:** 4, 8, 12, 16, 20, 24, 32, 48, 64. Use 2 only for fine alignment inside a control. Go for 4 to 8 inside a control, 12 to 16 between items in a group, 24 to 32 between groups, and 48 to 64 between page sections. Related things sit closer together than unrelated things.
4. **Few text sizes.** Use only the sizes listed in this file. Text people need to read is never below 12 on the web, 14 on Android or 11 on the Mac.
5. **Easy to tap.** The area that reacts is at least 44 x 44 on the web, 48 x 48 on Android and 28 x 28 on the Mac, with about 8 between neighbours. A small icon keeps its size and gets a bigger invisible area. Links inside a sentence are exempt. If 44 can't fit on the web, 24 x 24 is the floor.
6. **Easy to read.** Text has 4.5:1 contrast with what is behind it. Large text (24 and up, or 19 and up in bold), field borders, focus rings and icons that carry meaning have 3:1. Measure every new colour, in light and dark, and write the ratio next to it.
7. **Colour is never the only sign.** Add a word or an icon. One colour has one job.
8. **One main action per screen.** Make it stand out by style, not by size. A button that deletes or can't be undone is never the default, and it says what it will do.
9. **Every control has all its states:** normal, pressed, keyboard focus, off, busy and error, plus hover where there is a mouse. Never remove a focus ring without putting another one in its place.
10. **Forms:** the label stays visible above the field, and faded text inside a field is only an example. An error sits next to its field, says what is wrong and how to fix it, and keeps what the person typed. Don't show an error before they have finished typing.
11. **Design the quiet moments too:** empty, loading, done and failed. Loading must not make the page jump. Empty says what to do next. Progress is real, never made up.
12. **Motion explains a change, and is short** (under 300 ms unless this file names an exception). It stops when the device asks for less motion. Nothing important disappears on a timer unless people can still find it afterwards.
13. **Text can grow.** Every screen works 320 wide on the web, with text at 200%, and with words about 30% longer, as Hindi often is. Never fix the height of a box that holds text.
14. **Plain words, sentence case.** A button starts with a verb and names the result: "Save file", not "OK" or "Submit".
15. **Old code: fix what you touch.** Don't restyle a whole product to match these rules unless Kalpit asks for it.

**Before you call a screen done, look at it:** on the smallest and a normal screen, in light and dark if the product has both, with the keyboard only, with the longest text, and in its empty, busy and error states.

## The look: Paper desk

- **Grid-paper edges.** The page background is warm yellow paper with a 24px grid. Nobody reads or types on it, apart from the header and footer.
- **One white sheet.** All the work happens on a flat white area in the middle, at most 52rem wide.
- **Index cards in the directory only.** Tools are cards on the home and category pages, and nowhere else.
- **A rubber stamp on finish.** Red, tilted, one word. It is Desk's signature, so it appears only when a job is done or on its way.
- **Pencil, ink line and highlighter** belong to the wait screen and the file card. Don't add new desk objects without asking Kalpit.
- **Leave out:** glass, gradients, glows, heavy shadows, rounded pills, coloured icon tiles, emoji and stock illustrations.

## Colours

Light only. There is no dark version, so don't add half of one.

| Name | Job | On white | On paper |
|---|---|---|---|
| `--ink` | Text, main button, borders of controls | 16.8 | 14.5 |
| `--ink-soft` | Hints, secondary text, field borders | 7.7 | 6.7 |
| `--link` | Links, the drop zone while a file is over it | 8.4 | 7.2 |
| `--focus` | Focus ring only | 8.4 | 7.2 |
| `--stamp` | The stamp, and error text | 6.5 | 5.6 |
| `--ok` | "Runs on this device" and good news | 6.9 | 6.0 |
| `--rule` | Hairlines and dashes. Decoration only: 1.5 on white, so it can never be the only edge of a control | 1.5 | 1.3 |
| `--card-line` | The red line on an index card, and the edge of the install sheet and its arrow | 4.3 | 3.7 |
| `--marker` | Highlighter behind ink text (12.9) | | |
| `--added`, `--removed` | Text compare, always with an underline or a strike | | |

Red has two jobs, the stamp and errors. They never look alike: the stamp is big and tilted, and an error is a plain bold sentence.

## Text

Bricolage Grotesque for headings, IBM Plex Sans for the rest, the system monospace for numbers, file sizes and code. Keep the `latin-ext` files, because ₹ needs them.

| Use | Size |
|---|---|
| Page title | `clamp(2rem, 5vw, 2.75rem)` |
| Section heading | 1.5rem |
| Card title, tool name in a list, lead line, small heading | 1.15rem |
| Body, buttons, fields | 1.0625rem |
| Secondary text | 0.95rem |
| Hints, limits, file details | 0.9rem |
| Small capital tags only | 0.8rem |

The stamp and the big word on the wait screen size themselves to fit, so they are exempt. Keep lines under about 60 characters.

## Layout and corners

- Side margin 1rem on a phone. The white sheet has 1.25rem to 2.5rem of padding, growing with the screen.
- Boxes, buttons, fields and cards have 4px corners (`--radius`). The exceptions are the stamp (6px, and 8px on the wait screen), the picture of the app icon (13px), and full circles for dots, step numbers and round handles. A small picture or mark inside a card may use 2px.
- Separate things with space first, then with a `--rule` hairline. A shadow is allowed only on something that floats over the page, such as the install sheet.
- The file card, the picture frames and the wait screen keep their size before their content arrives, so nothing jumps.

## Components

Use the shared ToolShell and these classes. A tool never brings its own.

- **Main button** (`button-primary`): ink with white text, 44px tall. One per screen: the next real step.
- **Button** (`button`): white with an ink border, for every other action.
- **Quiet button** (`button-quiet`): underlined text, for small actions inside a card such as Replace or Remove.
- **Drop zone:** the big dashed box when there is no file, and a small file card once there is one. The options move up right under it.
- **Options:** one bordered group with a heading. The label sits above each field, with the hint under the label.
- **Result:** the heading, the numbers in monospace, Download as the main button, and the stamp in its own corner.
- **Errors:** what happened and what to do, in `--stamp`, next to the thing that caused it. Chosen files stay.

## Motion

Desk's named exceptions: the ink line (up to 700 ms), the wait screen's facts (up to 450 ms), its moving dash and rocking pencil (they loop while a job runs), and the install arrow (0.9 s, three times). Everything else follows the house rules. A tool's finished result is never held back for an animation. The file card on the home page may take up to 700 ms while the line is drawn round it.

## Known gaps (measured 23 December 2026)

Fix these when you touch the part, or when Kalpit asks. Delete the line once it is done.

- `site.css` uses 25 different spacing values, and about a quarter of the uses are off the scale (0.35, 0.4, 0.6 and 0.9rem are the common ones). There are 16 text sizes where the table above needs 7.
- The drag handles on Crop, Blur, Sign and Annotate (`.region-handle`, `.mark-end`) are 20px. The floor is 24px, and 44px is the target. The number boxes on Crop and Blur are a second way in.
- Errors show in one line at the bottom of the tool, not next to the field that caused them.
- A file tool shows two main buttons before a file is chosen (Choose and Run), and a result with several files has one for each file.
- The quiet button is 36px tall and the install sheet's close button is 40px. Both should react over 44px.
