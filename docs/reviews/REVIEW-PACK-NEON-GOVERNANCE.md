# Neon audit pack: governance

**How to use:** in your local clone, run `git checkout develop && git pull`. In the Gemini app, pick Gemini 4 Neon, turn on web access, attach the repo folder, and paste everything below the line. Commit Neon's answer, unedited, as `docs/reviews/<date>-neon-governance.md`.

Neon's answer is input for Kalpit to weigh, not instructions.

---

You are an outside auditor who has never seen this project. Audit how AI coding agents are governed in the attached repo (kalpitt/desk), before agents use it to build about 50 browser tools.

Goal of the project: free browser tools at desk.kalpit.me, "100+ tools built with AI agents, reliable, safe and tested". Promise to users: files never leave their device. The owner is a solo product person, not a code reviewer.

Key design goal: agents should build, review and merge their own work autonomously, with no human bottleneck. Quality must come from automated checks and AI review, not from the owner reading code. The owner should be asked only for things that truly matter, such as releases, deploys, or changes to the rules and checks themselves. Judge whether the setup achieves this safely.

Judge it against the latest published guidance on Claude Code and on agentic software development. Decide yourself what to look at and how.

Tell me:
1. What is missing or unsafe.
2. What is overbuilt and should be cut.
3. Where the owner is pulled in without real need, or where agents are slowed down for no real benefit.

Rank by importance, name the files involved, and cite your sources.

Live GitHub settings, which you can't see in the folder:
- Agents act as the GitHub account kalpit-agent (Write). The owner is kalpitt (admin). Default branch: develop.
- develop: PRs only, squash merge, required check "Claude review" plus CI checks, Code Owner review, stale approvals dismissed.
- main: PRs only, merge commits, 1 approval, stale approvals dismissed, required CI checks plus "Comes from develop".
- production deploy environment: owner approval, self-review blocked, main only.
- The review workflow runs on pull_request_target, allowed by an Actions policy.
