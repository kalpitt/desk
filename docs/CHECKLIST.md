# Kalpit's checklist

Things only Kalpit can do. Agents must not do these, and must never see the secret values.
Exact steps for items marked (5a), (5b) or (5e) will be confirmed by the Phase 0 platform-checks report in [research/](research/).

## GitHub

- [x] **Create the repo** `kalpitt/desk` (public, empty, no Pages). Done 2026-12-05.
- [ ] **Protect `main`.** Agents can't change repo settings here. Repo → Settings → Rules → Rulesets → New branch ruleset:
  - Name `Protect main`, Enforcement **Active**, Bypass list **empty**.
  - Target branches → Add target → **Include default branch**.
  - Tick: **Restrict deletions**, **Block force pushes**, **Require linear history**, **Require a pull request before merging** (required approvals 0, tick "Dismiss stale approvals" and "Require conversation resolution").
  - Leave **Require status checks** off until CI exists (Phase 1).
- [ ] **Bot identity (5e).** Create a separate GitHub account for agents (for example `desk-bot`), with its own email and 2FA.
  - Add it to `kalpitt/desk` as a collaborator with **Write** access (not Admin).
  - Do not give it access to any other repo.
- [ ] **Add the `GEMINI_API_KEY` secret (5b).** Repo → Settings → Secrets and variables → Actions → New repository secret. Use a free Google AI Studio key made for Desk only.
- [ ] **Security features (free on public repos).** Repo → Settings → Advanced Security: turn on Dependabot alerts, secret scanning and push protection.
- [ ] **Keep GitHub Pages off.** Repo → Settings → Pages should say it is not enabled. Check again after any repo settings change.
- [ ] **Required checks (later).** Once CI exists in Phase 1, add each check name to the `main` branch protection rule. An agent can list the exact names.

## Cloudflare

- [ ] **Account.** Use (or create) the Cloudflare account that holds the kalpit.me zone.
- [ ] **Deploy token for agents (5a).** My Profile → API Tokens → Create token → Custom token.
  - Permission: Account → Workers Scripts → Edit. Nothing else: **no DNS, no Zone rights**.
  - Account resources: this account only.
  - Add it to the repo as the Actions secret `CLOUDFLARE_API_TOKEN`.
  - Add the account ID as the Actions secret `CLOUDFLARE_ACCOUNT_ID`.
- [ ] **Custom domain desk.kalpit.me (5a).** After the first deploy, attach desk.kalpit.me to the Desk Worker yourself (Worker → Settings → Domains & Routes → Add custom domain). The agent token cannot do this, by design.
- [ ] **Web Analytics.** Cloudflare dashboard → Web Analytics → add desk.kalpit.me. Cookie-free. Share only the site token (not a secret) so it can go in the page.

## kalpit.me

- [ ] **Keep kalpit.me/desk as a redirect** to desk.kalpit.me on the kalpit.me site. Nothing in this repo should touch it.

## Reviews

- [ ] **Say "go"** for Phase 1 after reading the Phase 0 summary and the Gemini 4 Neon review.
