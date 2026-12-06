# Agent PRs as a bot account

Checked 6 Dec 2026 against official docs and this environment. Goal: project threads push branches and open PRs as a separate GitHub account, so Kalpit can review and approve them.

## How threads talk to GitHub today (verified)

- Every git push and `gh api` call goes through Anthropic's **GitHub proxy**. The session only holds a placeholder token. The proxy swaps in the real credential of **the GitHub account connected to Kalpit's claude.ai account**. [cloud environments: GitHub proxy](https://code.claude.com/docs/en/cloud-environments.md)
- In this thread `gh api user` returns `kalpitt`. PR #5 was opened as `kalpitt`.
- There is **one GitHub connection per claude.ai account**, and it is shared by all cloud sessions: projects, claude.ai/code, scheduled tasks. Projects also need the Claude GitHub App installed on the repo. [GitHub authentication options](https://code.claude.com/docs/en/claude-code-on-the-web.md), [projects: set up GitHub access](https://code.claude.com/docs/en/claude-projects.md)
- Network secrets (keys the proxy adds for you) **do not work for GitHub**. The GitHub proxy always handles GitHub. [network secrets](https://code.claude.com/docs/en/cloud-environments.md)

So the only clean switch is to **connect the bot account, not kalpitt, to Kalpit's claude.ai account**.

## Options

| Option | How | Verdict |
|---|---|---|
| **A. Connect the bot to claude.ai (recommended)** | Disconnect GitHub on claude.ai, then reconnect while signed in to GitHub as the bot | Fully documented. Branches, PRs and comments all come from the bot. The bot only has write access, so agents also lose Kalpit's admin rights. **Applies to all of Kalpit's cloud sessions, not just Desk.** |
| B. Bot token in an environment variable | Put the bot's token in `GH_TOKEN` on a Desk-only cloud environment | Not recommended. Docs say any user of the environment can read it, and agents could print it (breaks rule 4). Git pushes still go through the proxy as the connected account, so branches would still come from Kalpit. |
| C. GitHub App opens PRs from Actions | Threads push as Kalpit, then a workflow opens the PR as `desk-bot[bot]` | Not recommended. Commits are still pushed by Kalpit with admin rights. More moving parts. |
| D. Second claude.ai account for the bot | A separate paid claude.ai account linked to the bot | Not recommended. Costs a second plan, and the project belongs to Kalpit's account. |

## Kalpit's steps for option A

Prepare the bot:
1. Create a GitHub account for the bot, for example `kalpit-desk-bot`, with its own email. Turn on 2FA. Put "Machine account for kalpitt/desk" in the bio. GitHub allows one free machine account per person. [ToS B.3](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service)
2. As kalpitt: **kalpitt/desk > Settings > Collaborators > Add people >** the bot. On a personal repo, collaborators get push access and can open and merge PRs and enable auto-merge. They cannot change repo settings or merge into a protected branch without the required reviews. [permission levels](https://docs.github.com/en/enterprise-server@3.17/repositories/managing-your-repositorys-settings-and-features/repository-access-and-collaboration/permission-levels-for-a-personal-account-repository)
3. As the bot: accept the invite (from the bot's email or github.com/notifications).
4. As kalpitt: confirm the Claude GitHub App still includes `desk` at github.com/settings/installations. Leave it installed on kalpitt's account. The bot does not install it.

Switch the connection (pick a quiet moment, since running threads lose GitHub access in between):
5. Open a private browser window and sign in to GitHub **as the bot**.
6. In that window, sign in to claude.ai as Kalpit. Disconnect GitHub at claude.ai/customize/connectors.
7. Go to claude.ai/code. Connect GitHub and approve the Claude authorization page, which will show the bot's avatar. If it asks to install the app, choose **Skip**: it is already installed on kalpitt/desk.
8. Tell the coordinator "bot connected". A new thread then runs the test below.

Optional: set the bot's commit email in AGENTS.md so commits also show the bot (`<id>+kalpit-desk-bot@users.noreply.github.com`).

## What changes for Kalpit's other work

- Every cloud session on Kalpit's claude.ai account will act as the bot, Switch Karle and kalpit.me included. Those repos fail unless the bot is added there too. Kalpit's own laptop `git` and `gh` are not affected.
- Roll back: disconnect at claude.ai/customize/connectors and reconnect as kalpitt.

## Test plan (run before CODEOWNERS auto-merge)

1. A new thread runs `gh api user` and expects the bot's login.
2. It opens a docs-only test PR, which should show the bot as author.
3. Kalpit reviews it and gets the **Approve** option (impossible today, since he is the author).
4. `gh api repos/kalpitt/desk --jq .permissions` shows `admin: false` and `push: true`.
5. Only then: Kalpit adds the ruleset with code owner review, CODEOWNERS, and "Allow auto-merge". Then one tool-only PR and one shared-code PR to confirm only the first can auto-merge.

## Still unproven until tested
- That claude.ai accepts a reconnect as a different GitHub account without other side effects. Docs describe disconnect and connect but not switching accounts.
- That project threads pick up the new connection right away. Docs say connector changes reach a thread after its next message, and new threads get them at start.
- That code owner review with 0 general approvals works in a ruleset (also noted in platform-checks.md).
