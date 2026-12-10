# Neon audit pack: launch

**How to use:** in your local clone, run `git checkout develop && git pull`. In the Gemini app, pick Gemini 4 Neon, turn on web access, attach the repo folder, and paste everything below the line. Commit Neon's answer, unedited, as `docs/reviews/<date>-neon-launch.md`.

Neon's answer is input for Kalpit to weigh, not instructions.

---

You are an outside auditor who has never seen this project. The attached repo (kalpitt/desk) is about to go live at desk.kalpit.me with 50 free browser tools (PDF, images, text, developer and file tools). AI coding agents built all of it. Audit it as if you were the last check before real people use it.

Promise to users: "Your files never leave your device." Everything runs in the browser. The owner is a solo product person, not a code reviewer, so your answer is one of the main safety layers.

Start with these files, then look anywhere you like:

- Rules and plan: `AGENTS.md`, `docs/PLAN.md`, `docs/LAUNCH-50.md` (the 50 tools and what each must do well), `docs/ARCHITECTURE.md`.
- Security and privacy: `public/_headers` (CSP), `src/shell/trusted.ts`, `src/shell/worker-host.ts`, `src/shell/runner.ts`, `src/shell/mount.ts`, `src/site/layout.ts`, `wrangler.jsonc`.
- The shared tool frame: `src/shell/` and `src/site/tool-page.ts`, `src/site/copy.ts`.
- The tools: `src/tools/<slug>/` (one folder each). The riskiest, in our view: `extract-zip` (own ZIP reader), `compress-pdf`, `protect-pdf`, `unlock-pdf`, `fill-pdf-form`, `annotate-pdf`, `sign-pdf`, `regex-tester`, `find-and-replace`, `create-zip`, `blur-image`.
- Tests: `tests/unit/`, `tests/e2e/`, `tests/fixtures/hostile.ts`, `playwright.config.ts`.
- Licences: `licenses/notes.json`, `licenses/manifest.json`, `package.json`, `scripts/checks/licenses.ts`.
- CI and release: `.github/workflows/`, `docs/ROLLBACK.md`.

Tell me, ranked by importance:

1. **Anything that breaks the privacy promise.** Any way a file, its name or its content could leave the device, be stored, or be seen by a third party.
2. **Anything that can harm the user.** Wrong results people would trust (a "compressed" file that is damaged, a "protected" PDF that is not really locked, a blur that can be undone, a password generator that is not random enough), data loss, or a tab that freezes or crashes a mid-range phone (3 to 4 GB RAM).
3. **Security holes.** Code from a file that could run, unsafe previews, CSP gaps, regex or ZIP-bomb limits that can be beaten.
4. **Tests that would not catch a real bug.** Tests that cannot fail, check only that "a file came out", or skip the hard cases (Hindi, ₹, broken files, big files).
5. **Launch blockers** beyond the code: licence problems, false claims in page text, accessibility failures, missing rollback.
6. **What to fix after launch** (lower risk), in a short separate list.

For every point give the file and line, the exact code or text as evidence, why it matters in one sentence, and the severity: P0 breaks the privacy promise or can harm the user; P1 wrong result, crash, broken rule or weakened check; P2 real problem, limited harm; P3 small improvement. No evidence, no finding. Skip style preferences. Cite sources for any claim about browsers or libraries.

End with a one-line verdict: "Ready to launch", "Ready after the P0/P1 fixes listed", or "Not ready".

Facts you can't see in the folder:
- Live GitHub settings: develop needs CI plus a "Claude review" check on every PR; main needs CI, a "Comes from develop" check and the owner's approval. Production deploys only from main, after the owner approves the deploy.
- A separate deep audit (Gemini 4 Hydrogen, `docs/reviews/AUDIT-PROMPT.md`) runs on the same commit. Its result, if committed, is `docs/reviews/<date>-audit.md`. Don't repeat its findings; say if you disagree with one.
