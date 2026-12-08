# Kalpit's checklist

Things only Kalpit can do. Agents never see secret values. Phase 0 decisions: [research/decisions-2026-12-06.md](research/decisions-2026-12-06.md).

## Done

Repo (public, Pages off), rulesets "Protect Main" (merge only) and "Protect develop" (squash only), both with an empty bypass list. `production` Environment with you as reviewer and the Cloudflare token and account ID as environment secrets. Secret scanning and push protection. agy on the Mac.

## Agent account (done 7 Dec 2026)

Account `kalpit-agent`, Write collaborator, connected to your claude.ai, so cloud threads act as it (no `AGENT_GH_TOKEN` needed there). `CLAUDE_CODE_OAUTH_TOKEN` is set and `Claude review` is required on develop.

## Now that agents use their own account

Done 7 Dec 2026: Code Owners review on Protect develop; 1 approval and the required check `Comes from develop` on Protect Main; Prevent self-review on production.

Done 8 Dec 2026: default branch `develop`; Protect Main targets `main` by name; stale approvals dismissed on both branches; production deploys from `main` only; Actions policy allows `pull_request_target` for `claude-review.yml` only.

## After the governance cleanup merges (one time)

- [Secrets](https://github.com/kalpitt/desk/settings/secrets/actions): delete `GEMINI_API_KEY` (nothing uses it any more).
- On the Mac: remove the launchd job that ran agy reviews on each PR (`audit.sh --pr` no longer exists). The checkpoint audit stays.

## Per checkpoint

Read the checkpoint PR, approve it on GitHub, then approve the deploy. Neon review when it is a milestone.

## Cloudflare and kalpit.me

- Attach desk.kalpit.me as a Custom Domain after the first deploy (a Mac thread can do it in your Chrome). Delete any old `desk` CNAME first.
- Web Analytics after launch: site token into the repo variable `CF_BEACON_TOKEN`.
- Keep kalpit.me/desk a redirect to desk.kalpit.me.
- If a deploy breaks the site: [ROLLBACK.md](ROLLBACK.md).

## After launch

Search Console and Bing Webmaster Tools: verify desk.kalpit.me and submit `sitemap.xml`.
