# Kalpit's checklist

Things only Kalpit can do. Agents never see secret values. Phase 0 decisions: [research/decisions-2026-12-06.md](research/decisions-2026-12-06.md).

## Done

Repo (public, Pages off), rulesets "Protect Main" (merge only) and "Protect develop" (squash only), both with an empty bypass list. `production` Environment with you as reviewer and the Cloudflare token and account ID as environment secrets. Secret scanning and push protection. agy on the Mac.

## Agent account (done 7 Dec 2026)

Account `kalpit-agent`, Write collaborator, connected to your claude.ai, so cloud threads act as it (no `AGENT_GH_TOKEN` needed there). `CLAUDE_CODE_OAUTH_TOKEN` is set and `Claude review` is required on develop. If a Mac agent ever needs GitHub writes, give it a [fine-grained token](https://github.com/settings/personal-access-tokens/new) made in `kalpit-agent`: only `kalpitt/desk`; Contents, Pull requests, Issues, Actions, Workflows read and write; Metadata read; 90 days. Never in chat.

## Now that agents use their own account (one time)

- [Protect develop](https://github.com/kalpitt/desk/settings/rules/28883815): tick **Require review from Code Owners**.
- [Protect Main](https://github.com/kalpitt/desk/settings/rules/28849038): required approvals **1**; add the check `Comes from develop`.
- [production Environment](https://github.com/kalpitt/desk/settings/environments): tick **Prevent self-review** (the agent account merges checkpoints, so you can still approve the deploy).

## Per checkpoint

Read the checkpoint PR, approve it on GitHub, then approve the deploy. Neon review when it is a milestone.

## Cloudflare and kalpit.me

- Attach desk.kalpit.me as a Custom Domain after the first deploy (a Mac thread can do it in your Chrome). Delete any old `desk` CNAME first.
- Web Analytics after launch: site token into the repo variable `CF_BEACON_TOKEN`.
- Keep kalpit.me/desk a redirect to desk.kalpit.me.
- If a deploy breaks the site: [ROLLBACK.md](ROLLBACK.md).

## After launch

Search Console and Bing Webmaster Tools: verify desk.kalpit.me and submit `sitemap.xml`.
