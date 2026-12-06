<!--
Checkpoint PR: develop → main. Use for the end of Phase 1, the end of each batch, and launch.
Open it with ?template=checkpoint.md on the compare URL. Fill every row with GREEN or RED and a link.
Kalpit merges only when every row is GREEN. Agents never merge this PR.
-->

## Readiness

| # | Check | Status (GREEN / RED) | Evidence (link) |
| --- | --- | --- | --- |
| 1 | All required checks pass on the head commit | | |
| 2 | Claude subagent reviews: no open P0/P1 on any PR merged into develop since the last checkpoint | | |
| 3 | Gemini 4 Hydrogen PR reviews and protected files reviews: no open P0/P1 on any PR merged into develop since the last checkpoint (including PRs reviewed by agy after quota ran out) | | |
| 3b | Settled review disputes since the last checkpoint: each one listed with who settled it (Hydrogen withdrew it, or Neon) and a link ([DISPUTES.md](../../docs/reviews/DISPUTES.md)) | | |
| 4 | Deep audit (`scripts/audit.sh`, `docs/reviews/<date>-audit.md`) on this head commit: no open P0/P1 | | |
| 5 | Gemini 4 Neon review done (`docs/reviews/<date>-neon-<milestone>.md`) and each point answered | | |
| 6 | Real-phone test done (device, browser, tools tried, result) | | |

Overall: **GREEN / RED**. If any row is RED, say what is missing and who it waits on.

## What changed

Plain English, for a non-developer. Tools added or changed, shared code changed, anything users will notice.

-

## See it

- Preview link: (a preview of this exact commit; never the live site)
- Screenshots: home, each new or changed tool (desktop and phone), the 404 page

## Protected changes since the last checkpoint

Every merged PR that changed a protected file (`scripts/review/protected.ts`), one line each in plain words: what changed and why, and the protected files review result.

-

## Risks

What could go wrong after this goes live, and how we would notice.

-

## Decisions needed from Kalpit

Numbered. Each with options and a recommendation. Write "None" if none.

1.
