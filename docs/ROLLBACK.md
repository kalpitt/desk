# Rollback: putting the previous version of Desk back

For Kalpit. Use this when the live site is broken after a deploy, or the "Live smoke test" job in the Deploy workflow fails. It takes about two minutes and needs no code.

## 1. Roll back in Cloudflare (fastest)

1. Open the [Cloudflare dashboard](https://dash.cloudflare.com) and go to **Workers & Pages**.
2. Select **desk**, then the **Deployments** tab.
3. Find the version **before** the broken one (newest is at the top). On its row, select the **three dots**, then **Rollback**, and confirm.
4. Open [desk.kalpit.me](https://desk.kalpit.me) in a private window and check it works.

Notes from [Cloudflare's rollback docs](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/):
- You can go back to any of the last 100 versions, if they are less than 30 days old.
- It takes a short while to reach every location. A page someone loaded just before may still ask for the newer files for a few minutes.

## 2. Tell a thread

In the Desk project chat, say "rolled back desk.kalpit.me" and paste the link to the failed Deploy run. A thread will:
- find the cause,
- open a fix PR into `develop` (normal checks and reviews),
- open a checkpoint PR when the fix is ready.

Do not merge a revert straight into `main`. Fixes go through `develop` like everything else.

## 3. Important: the next deploy replaces the rollback

A rollback only changes what Cloudflare serves. `main` still holds the broken code, so the next approved deploy would bring it back. Until the fix lands on `main`:
- **Reject** any Deploy run waiting for approval (Actions tab → the waiting run → Review deployments → Reject).

## If the dashboard is not available

A thread on your Mac can run `npx wrangler rollback` with your Cloudflare login. Ask for it in the project chat. Agents in the cloud cannot do this: the deploy token only exists inside the approved Deploy job.

## Checking it worked

The smoke test can be run by anyone against the live site:

```sh
node scripts/checks/smoke.ts https://desk.kalpit.me
```

It checks the home page, privacy and licences pages, the security headers, a real 404, and that all assets load.
