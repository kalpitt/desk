# Kalpit's checklist

Things only Kalpit can do. Agents never see secret values. Phase 0 decisions: [research/decisions-2026-12-06.md](research/decisions-2026-12-06.md).

## Done

Repo (public, Pages off), rulesets "Protect Main" (merge only) and "Protect develop" (squash only), both with an empty bypass list. `production` Environment with you as reviewer and the Cloudflare token and account ID as environment secrets. Secret scanning and push protection. agy on the Mac.

## Agent account (7 Dec 2026)

1. Create a GitHub account for the agents (private window, new email, 2FA on).
2. [Collaborators](https://github.com/kalpitt/desk/settings/access): add it with role **Write**.
3. In that account, make a [fine-grained token](https://github.com/settings/personal-access-tokens/new): only `kalpitt/desk`; Contents, Pull requests, Issues, Actions, Workflows read and write; Metadata read; nothing else; 90 days. Put it where the agents run (cloud environment `AGENT_GH_TOKEN`, the Mac agent setup). Never in chat.
4. `CLAUDE_CODE_OAUTH_TOKEN` repo secret: run `claude setup-token` on the Mac and paste the result into [Actions secrets](https://github.com/kalpitt/desk/settings/secrets/actions). It uses your Pro plan. Do this before merging the governance PR.
5. Right after you merge the governance PR: [Protect develop](https://github.com/kalpitt/desk/settings/rules/28883815) required checks: add `Claude review`, remove `Hydrogen review` and `Protected files review` (they no longer run, so PRs wait until you swap them).
6. Once agents use their own account:
   - [Protect develop](https://github.com/kalpitt/desk/settings/rules/28883815): tick **Require review from Code Owners**.
   - [Protect Main](https://github.com/kalpitt/desk/settings/rules/28849038): required approvals **1**; add the check `Comes from develop`.
   - [production Environment](https://github.com/kalpitt/desk/settings/environments): tick **Prevent self-review** (the agent account merges checkpoints, so you can still approve the deploy).
   - `GEMINI_API_KEY` secret: delete it (no workflow uses it now).

## Per checkpoint

Read the checkpoint PR, approve it on GitHub, then approve the deploy. Neon review when it is a milestone.

## Cloudflare and kalpit.me

- Attach desk.kalpit.me as a Custom Domain after the first deploy (a Mac thread can do it in your Chrome). Delete any old `desk` CNAME first.
- Web Analytics after launch: site token into the repo variable `CF_BEACON_TOKEN`.
- Keep kalpit.me/desk a redirect to desk.kalpit.me.
- If a deploy breaks the site: [ROLLBACK.md](ROLLBACK.md).

## After launch

Search Console and Bing Webmaster Tools: verify desk.kalpit.me and submit `sitemap.xml`.
