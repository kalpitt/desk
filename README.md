# Desk

Free everyday browser tools at [desk.kalpit.me](https://desk.kalpit.me): PDF, images, text, developer and data, security, converters.

**Your files never leave your device.** Every tool runs in your browser. Nothing is uploaded, there are no cookies, and all libraries are self-hosted. Visits are counted anonymously with Cloudflare Web Analytics, and app installs with a count per app per day.

Desk is built by Kalpit Tiwari with AI agents. The goal is 100+ tools, every one reliable, safe and tested.

## Status

Live at [desk.kalpit.me](https://desk.kalpit.me) with 50 tools for PDFs, images, text and code. What comes next is in [docs/PLAN.md](docs/PLAN.md).

## Run it

Needs Node 22.18 or newer.

```sh
npm ci --ignore-scripts   # never run package install scripts
npm run build             # builds the site into dist/
npm run serve             # serves dist/ at http://127.0.0.1:8788 with the real headers
npm test                  # unit tests
npm run test:e2e          # browser tests (builds the test pages first)
```

## Where things are

| File | What it is |
| --- | --- |
| [AGENTS.md](AGENTS.md) | Rules every agent (and human) follows in this repo |
| [docs/PLAN.md](docs/PLAN.md) | The plan: decisions, launch tools, phases |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the code fits together and how to add a tool |
| [docs/CHECKLIST.md](docs/CHECKLIST.md) | Setup steps only Kalpit can do |
| [docs/research/](docs/research/) | Phase 0 research reports |

## Licence

[MIT](LICENSE). Third-party code shipped by Desk must be MIT, Apache-2.0, BSD, ISC or 0BSD; fonts may be OFL-1.1; LGPL code only as separate, unchanged files. The list is on the site at [/licenses](https://desk.kalpit.me/licenses).
