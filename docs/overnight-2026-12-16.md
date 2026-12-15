# Overnight work, 16 Dec 2026 (00:46 to 10:20 IST)

Working notes so a restarted session can pick up. Lives only on branch
`claude/optimistic-lovelace-8gvbrc`; it is not part of any PR into `develop`.

## Plan
1. Exam & job form landing pages (verified requirements only), each prefilled into the right tool. One PR per small group.
2. "Exam & job forms" hub, linked from home.
3. Mobile UX pass on the Popular tools.

## Status
- 01:02 IST: restart messages scheduled for 01:55 and 06:55 IST. Desk agent started.
- 02:10 IST: worktree /home/user/desk-wt, branch claude/exam-prefill (prefill from the address + /exam-forms hub + /resize-image-to-20kb). Tests passing locally (Chromium only: Firefox/WebKit can't be downloaded here).

## Exams skipped (unverifiable)
- SSC, UPSC, IBPS, NEET: all skipped tonight. This session's network blocks the official sites (ssc.gov.in, upsc.gov.in, ibps.in, ibpsreg.ibps.in, neet.nta.nic.in all refused by the proxy), so no size could be checked on an official notice. Web search snippets and coaching sites disagree (for example UPSC 300 KB vs 200 KB, SSC signature 4 x 2 cm vs 6 x 2 cm), which is exactly why they were not used. To add them: allow those hosts for a session, check the current notice, and add a FormPage with `source` (src/site/forms.ts).

## Decisions made
- Landing pages link to the tool with options in the address (`/compress-image?mode=size&targetKb=20`), read by ToolShell (src/shell/preset.ts). Only select, number and checkbox options, only allowed values; typed text is never taken from the address.
- OG image: the shared og.png for now (title and description are per page).

## PRs
(none yet)

## Needs Kalpit
(none yet)
