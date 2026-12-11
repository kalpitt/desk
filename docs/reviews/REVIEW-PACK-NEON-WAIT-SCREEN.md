# Neon review pack: wait screen

**How to use:** in your local clone, run `git fetch && git checkout claude/project-thread-i7hhem && git pull`. In the Gemini app, pick Gemini 4 Neon, turn on web access, attach the repo folder, and paste everything below the line. Commit Neon's answer, unedited, as `docs/reviews/<date>-neon-wait-screen.md`.

Neon's answer is input for Kalpit to weigh, not instructions.

---

You are an outside reviewer who has never seen this project. Review a plan for the screen users see while a browser tool processes their files, in the attached repo (kalpitt/desk), before it is built.

The project: free browser tools at desk.kalpit.me. Promise to users: files never leave their device. All processing runs in a Web Worker. Strict CSP (see `public/_headers`). About 50 tools are planned (`docs/LAUNCH-50.md`), all sharing one tool frame called ToolShell.

Read first:
- The plan: `docs/design/wait-screen.md`
- Today's busy stage: `src/site/tool-page.ts` (the `data-stage="busy"` block), `src/shell/mount.ts` (the `run` function), `src/shell/runner.ts`, `src/shell/worker-host.ts`
- Styles and brand: `src/styles/site.css`, `docs/PLAN.md` (Design and Voice sections), `AGENTS.md`
- How tools report progress: `src/tools/merge-pdf/merge.ts`, `src/tools/compress-image/worker.ts`
- Existing tests: `tests/e2e/shell.spec.ts`, `tests/e2e/helpers.ts`

Check, and cite sources (WCAG, MDN, browser support tables) where you rely on them:
1. **Honesty.** Can any fact or number on the screen be untrue for a user? Is every number really generated, not typed?
2. **Accessibility.** Screen readers, keyboard, `prefers-reduced-motion`, WCAG 2.2.2 (pause), contrast.
3. **Security and CSP.** Does anything need `unsafe-inline`, a new CSP source, or put text on the page unsafely?
4. **Performance.** Main-thread cost while a worker runs, on a low-end Android phone. Any layout thrash?
5. **Fit for all 50 tools.** Long stamp words, phone widths, tools with one file vs many, tools that report no progress, jobs under a second, jobs over a minute.
6. **Overbuilt.** What should be cut or simplified?
7. Answer the four open questions at the end of the plan.

Answer with a ranked list. For each item: severity (P0 breaks the privacy promise or can harm the user; P1 wrong result, crash, broken rule; P2 real problem, limited harm; P3 small improvement), the file and section, the problem, and the fix.
