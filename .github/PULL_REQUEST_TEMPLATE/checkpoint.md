<!--
Checkpoint PR: develop → main. Use for the end of Phase 1, the end of each batch, and launch.
Open it with ?template=checkpoint.md on the compare URL. Fill every row with GREEN or RED and a link.
Kalpit approves only when every row is GREEN; then the agent merges it (merge method `merge`).
GitHub already blocks the merge if a required check failed, so checks are not listed here.
-->

## Readiness

| # | Check | Status (GREEN / RED) | Evidence (link) |
| --- | --- | --- | --- |
| 1 | Deep audit (`scripts/audit.sh`, `docs/reviews/<date>-audit.md`) on this head commit: no open P0/P1 | | |
| 2 | Milestones only (end of Phase 1, launch): Gemini 4 Neon review done (`docs/reviews/<date>-neon-<milestone>.md`) and each point answered; otherwise "not a milestone" | | |
| 3 | Real-phone test of the heaviest new tools and any ToolShell change (device, browser, tools tried, result) | | |

Overall: **GREEN / RED**. If any row is RED, say what is missing and who it waits on.

## What changed

Plain English, for a non-developer. Tools added or changed, shared code changed, anything users will notice.

-

## See it

- Preview link: (a preview of this exact commit; never the live site)
- Screenshots: home, each new or changed tool (desktop and phone), the 404 page

## Protected changes since the last checkpoint

Every merged PR that changed a file in `.github/CODEOWNERS`, one line each in plain words: what changed and why.

-

## Risks

What could go wrong after this goes live, and how we would notice.

-

## Decisions needed from Kalpit

Numbered. Each with options and a recommendation. Write "None" if none.

1.
