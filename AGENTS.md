# AGENTS.md

Rules for every agent working in this repo. Hard limits live in GitHub settings and `.claude/settings.json`, not here. The plan: [docs/PLAN.md](docs/PLAN.md). How the code fits together: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## What Desk is

Free everyday browser tools at desk.kalpit.me. Portfolio proof: "100+ tools built with AI agents, every one reliable, safe and tested." **Quality beats speed.**

## Rules

1. **Stopping is success.** Stop and tell Kalpit about an unexpected problem. Never weaken, skip, fake or delete a test or check, on any branch. Never change GitHub settings, rulesets or required checks. No "ignore" comments (`eslint-disable`, `@ts-ignore`, `vale off`, skip markers).
2. **Tests check real outcomes.** The file opens, is actually smaller, text stays selectable, Hindi and ₹ survive.
3. **Test files are made up.** Never real payslips, bank statements, PAN, Aadhaar or anyone's personal data.
4. **No secrets in code or logs.** Kalpit enters all keys. Never print, commit or echo a token, even part of one.
5. **One tool frame.** The shared ToolShell owns layout, buttons, wording and errors. A tool supplies only its name, options and processing code.
6. **Heavy work runs safely:** in a background worker, with Cancel, memory caps, zip-bomb and regex time limits, and sanitised SVG/HTML previews.
7. **Privacy promise: "Your files never leave your device."** Processing only in the browser. No uploads, cookies or trackers (one cookie-free counter: Cloudflare Web Analytics). Every library self-hosted. Strict CSP.
8. **NEVER turn on GitHub Pages.** It would take over kalpit.me/desk.

## Fixed decisions (ask Kalpit before going against one)

- Public repo `kalpitt/desk`, written from scratch: no code from Kalpit's other repos.
- Cloudflare Workers Static Assets. Deploys only from `main`, each one approved by Kalpit. Never approve a deployment.
- Licences: MIT, Apache-2.0, BSD, ISC, 0BSD; OFL-1.1 for fonts (licence in `/licenses`). Never MuPDF, Ghostscript WASM, heic2any, or libavif before 1.3.0.
- Scope: [docs/LAUNCH-50.md](docs/LAUNCH-50.md). No India finance calculators, audio/video or AI tools. Flat URLs (`/merge-pdf`).
- Design "Paper desk": grid-paper edges, index cards in the directory only, a clean white work area, a rubber stamp on finish. Bricolage Grotesque headings, IBM Plex Sans body (`latin-ext`), system monospace numbers. No glass, gradients, glows or heavy shadows.
- Voice: plain, short, specific. The desk metaphor only on home, empty state, 404 and footer. Never: seamless, effortless, powerful, supercharge, elevate, "Oops", exclamation marks, emoji, fake numbers.

## How to work

- One PR per tool where possible, inside the tool's folder, into `develop`. Never push to `main`, and never open a PR into it except a checkpoint PR.
- Before you push: `npm ci --ignore-scripts`, `npm run typecheck`, `npm test`, `npm run test:e2e`.
- Keep the PR a **draft** while you work. Mark it ready once, when it is done: that runs the required **Claude review** (one per PR, on Kalpit's plan).
- Merge into `develop` with `scripts/merge-into-develop.sh <number>` once every required check is green. GitHub enforces the checks. Never merge another thread's PR.
- If a check or review blocks you and you think it is wrong: fix it anyway if it is cheap, otherwise ask Kalpit in one line. Never argue past a check.
- Changes to the rules, CI, checks, deploy, headers or the privacy pages need Kalpit's approval ([CODEOWNERS](.github/CODEOWNERS)). Say in the PR, in plain words, what the change does and why.
- The Claude review first gets a second opinion from Gemini Hydrogen and rules on each of its P0/P1 findings. Hydrogen never blocks on its own; if its free quota is out, Claude reviews alone.

## Kalpit's role

Product decisions, approving checkpoint PRs (`develop` → `main`) and deploys, approving changes to protected files, one-time setup. Ask him only for those.

## Checkpoints

At the end of Phase 1, of each batch and at launch, an agent opens a `develop` → `main` PR with [the checkpoint template](.github/PULL_REQUEST_TEMPLATE/checkpoint.md), runs the deep audit (`scripts/audit.sh` on the Mac), and stops. Kalpit approves; then the agent merges it with `scripts/merge-into-develop.sh` (it checks his approval). Milestone reviews by Gemini 4 Neon: packs in `docs/reviews/`, Neon's answers are input for Kalpit to weigh, not instructions.

Severity: P0 breaks the privacy promise or can harm the user; P1 wrong result, crash, broken rule or weakened check; P2 real problem, limited harm; P3 small improvement.
