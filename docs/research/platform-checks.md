# Platform checks (Phase 0, item 5)

Checked 5 Dec 2026 against official docs. "Verified" means I read it in the docs or ran it. "Not verified" means test it in Phase 1.

## Changes to the plan (read this first)

| # | Finding | Effect on plan | Fix |
|---|---|---|---|
| 1 | Adding a custom domain from Wrangler needs the **Workers Routes** permission on the zone. | Conflicts with "no DNS or zone rights" for the agent token. | Kalpit attaches `desk.kalpit.me` once in the dashboard. The repo config has no `routes`. Agent token = Editor on the Desk Worker only. |
| 2 | Impeccable flags **Inter** as `overused-font`, a failing finding (exit 2). I ran it. | Every page fails CI with the decided body font. | Kalpit picks: keep Inter and allowlist **only Inter** with `npx impeccable ignores add-value overused-font Inter --reason "..."` (writes `.impeccable/config.json`, still read with inline ignores off; other overused fonts still fail), or choose another body font. Corrected 6 Dec 2026: an earlier version said the whole rule had to be turned off. |
| 3 | **Gemini 4 Neon is not on the free API tier.** Only Hydrogen is. | The Neon review pack cannot run from CI for free. | Paste the pack into the Gemini app by hand (as planned), or add billing. |
| 4 | Gemini CLI headless returns a JSON envelope, but **cannot force a JSON schema** on the answer. | "Structured JSON output" is not guaranteed through the CLI. | Call the Gemini API directly with a schema for the review verdict (see section b). |
| 5 | Free-tier Gemini prompts may be **used to improve Google products and read by human reviewers**. | Fine for a public repo. | Send only the diff. Never secrets or real personal data (already rule 3 and 4). |
| 6 | Vale has **no flag to ignore `<!-- vale off -->` comments**. | "Inline ignores off" is not enforceable by Vale alone. | Add a small CI check that fails on `vale off` / `vale ... = NO` in source. |

## (a) Cloudflare Workers Static Assets

Verified:
- An assets-only Worker (no `main` script) serves a folder of files. Static asset requests are **free and unlimited**. [billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations)
- `not_found_handling: "404-page"` serves the nearest `404.html`. [static assets](https://developers.cloudflare.com/workers/static-assets/)
- Headers: a `_headers` file in the asset folder. Max **100 rules**, **2,000 characters per line** (a strict CSP fits). Headers are **not** applied to responses made by Worker code, so stay assets-only to keep the CSP on every page. [headers](https://developers.cloudflare.com/workers/static-assets/headers/)
- Custom domain: dashboard path *Workers & Pages > Desk > Settings > Domains & Routes > Add > Custom Domain*. Cloudflare creates the DNS record and certificate. Fails if a CNAME already exists for `desk`. [custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
- Token: since 15 Sep 2026 tokens can be scoped to **one Worker** (roles: Metadata read, Content read, Editor, Admin). Editor can deploy but not delete. Routes and custom domains also need zone **Workers Routes**, which we leave out. [Cloudflare blog](https://blog.cloudflare.com/workers-granular-authorization/)
- GitHub Actions: `cloudflare/wrangler-action@v4`, secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, trigger on push to `main`. [CI guide](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)

Suggested `wrangler.jsonc` (inferred from docs):
```jsonc
{
  "name": "desk",
  "compatibility_date": "2026-12-05",
  "assets": { "directory": "./dist", "not_found_handling": "404-page" },
  "workers_dev": false,      // otherwise defaults to true when no routes: duplicate public copy
  "preview_urls": false
}
```

Not verified: whether `wrangler deploy` keeps a dashboard-added custom domain when `routes` is absent. Test on the first deploy before anything public points at it.

## (b) Gemini 4 Hydrogen reviews from GitHub Actions

Verified:
- Model ID **`gemini-4-hydrogen`**, on **free and paid** tiers. [what's new](https://aistudio.google.com/docs/whats-new-gemini-4-hydrogen), [models](https://aistudio.google.com/docs/latest-model)
- Free-tier limits are **not published** as numbers. They show per project at aistudio.google.com/rate-limit. Kalpit should read them there after creating the key.
- Structured output: API `response_format` with `"type": "text"`, `mime_type: "application/json"` and a `schema`, on the Interactions API (`POST /v1beta/interactions`). The new response schema is the default since June 2026, so no `Api-Revision` header is needed. Docs examples use `gemini-4-hydrogen`. [migration guide](https://aistudio.google.com/docs/interactions-breaking-changes-may-2026) [structured output](https://aistudio.google.com/docs/structured-output)
- Gemini CLI (`@google/gemini-cli` 0.72.0, Apache-2.0): headless with `-p`, `--output-format json` gives `{response, stats, error}`. Exit codes 0, 1, 42 (bad input), 53 (turn limit). No schema option. [headless](https://geminicli.com/docs/cli/headless/)
- Official action `google-github-actions/run-gemini-cli` (Apache-2.0): inputs `gemini_api_key`, `gemini_model`, `prompt`, `settings`. [repo](https://github.com/google-github-actions/run-gemini-cli)
- Data use on free tier: see finding 5. [terms (Oct 2025)](https://ai.google.dev/gemini-api/terms-archive/terms_10_07_25)

Recommendation: a plain `curl` call to the API with a fixed schema (for example `{verdict: pass|fail, findings: [{file, line, severity, reason}]}`), run on `pull_request` (not `pull_request_target`), read-only token, then a step that fails the check on `fail`. Simpler and safer than running an agent CLI with tools in CI.

Not verified: exact CLI flags for model and approval mode (not on the pages I read).

## (c) Vale with ai-tells on built HTML

Verified (docs only: the sandbox blocked downloading the Vale binary, so I did not run it):
- Vale lints `.html` natively. Skips `script`, `style`, `pre`, `noscript`, `iframe`, and inline `code`, `kbd`, `samp`. Lints `alt` text and meta description. [HTML format](https://docs.vale.sh/formats/html)
- Package **ai-tells** (`tbhb/vale-ai-tells`), **MIT**, v1.37.0 (15 Sep 2026), ~137 rules, all at error level. Install: `Packages = ai-tells`, then `vale sync`. Pin the release URL rather than the bare name. [package](https://vale.sh/explorer/ai-tells), [repo](https://github.com/tbhb/vale-ai-tells)
- The package example only covers `[*.md]`. Add `[*.html]` with `BasedOnStyles = Vale, ai-tells` and point Vale at `dist/`.
- Known noisy rules on technical text: `EmptyPadding`, `CataphoricForecasting`, `ContrastiveNegation`, `ColonUsage`, `BareHolds`, `NamedAdjective`. Turning any off is a `.vale.ini` change, so it waits for Kalpit.
- Vale honours `<!-- vale off -->` comments. See finding 6.

## (d) Impeccable CI checks

Verified by running `impeccable@4.13.2` (Apache-2.0, released 3 Dec 2026):
- `npx impeccable detect --no-inline-ignores --github dist/` gives PR annotations. `--sarif` and `--json` also exist.
- Exit codes: 0 clean (advisories allowed), 1 could not scan, 2 findings.
- `--no-inline-ignores` ignores `impeccable-disable*` comments but still reads `.impeccable/config.json`. Do **not** use `--no-config` (it would also drop our design config).
- Sample page with Inter and a gradient heading: 4 findings, exit 2 (`overused-font`, `gradient-text`, `ai-color-palette`). See finding 2.
- Per-value allowlist (checked 6 Dec 2026): `impeccable ignores add-value overused-font Inter` makes Inter pass while Roboto still fails, with `--no-inline-ignores`. **Plus Jakarta Sans** is also on the overused list and fails; IBM Plex Sans and Bricolage Grotesque pass.
- It releases almost daily (beta 4.13.3 on 4 Dec) and downloads an engine binary at runtime. Pin the exact version.
- [detector docs](https://www.greptile.com/grepository/pbakaus/impeccable/docs/detector-command-and-configuration), [npm README](https://www.npmjs.com/package/impeccable)

## (e) Agent identity, rulesets, required checks

Verified:
- GitHub terms allow **one free machine account** per person, used only for automated tasks. [ToS B.3](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service)
- Rulesets work on **public repos on GitHub Free**. [about rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets)
- Rules available: require PR, required approvals, dismiss stale approvals, require code owner review, required status checks pinned to an expected source app, block force pushes, allowed merge methods. [available rules](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)

How rule 7 maps onto GitHub:
- Ruleset on `main`: PR required, **0 general approvals**, **code owner review required**, required checks (build, tests, Vale, Impeccable, Claude review, Gemini review), block force push and deletion, squash only, empty bypass list.
- `CODEOWNERS`: `* @kalpitt`, with tool folders (for example `/src/tools/*/`) left without an owner. Result: a PR inside one tool folder can auto-merge after checks; anything else waits for Kalpit. `CODEOWNERS` and `.github/` stay owned by Kalpit.
- Bot account: collaborator with **write** (not admin), fine-grained token limited to `kalpitt/desk`. Turn on "Allow auto-merge".

Not verified: that code owner review works with 0 general approvals in a ruleset. Test it on the real repo with one tool-only PR and one shared-code PR.

## Kalpit-only steps found here
1. Create the machine account, add it as a write collaborator, make its fine-grained token.
2. Create the Desk Worker, attach `desk.kalpit.me` in the dashboard, create the Worker-scoped Editor token, add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets.
3. Create the AI Studio key, add `GEMINI_API_KEY`, note the Hydrogen limits shown at aistudio.google.com/rate-limit.
4. Decide on Inter (finding 2).
