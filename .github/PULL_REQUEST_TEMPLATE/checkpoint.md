<!--
Checkpoint PR: develop → main. Use for the end of Phase 1, the end of each batch, and launch.
Open it with ?template=checkpoint.md on the compare URL. Fill every row with GREEN or RED and a link.
Kalpit approves only when every row is GREEN; then the agent merges it with scripts/merge-into-develop.sh.
-->

## Readiness

| # | Check | Status (GREEN / RED) | Evidence (link) |
| --- | --- | --- | --- |
| 1 | All required checks pass on the head commit | | |
| 2 | Every PR merged into develop since the last checkpoint passed the Claude review check | | |
| 3 | Deep audit (`scripts/audit.sh`, `docs/reviews/<date>-audit.md`) on this head commit: no open P0/P1 | | |
| 4 | Gemini 4 Neon review done (`docs/reviews/<date>-neon-<milestone>.md`) and each point answered | | |
| 5 | Real-phone test done (device, browser, tools tried, result) | | |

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
