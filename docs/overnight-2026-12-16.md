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
- #130 Compress PDF: To a size in KB. **Merged** 06:56 IST (replaced draft #129). Claude review: pass, no findings.
- #132 Tools take their options from the address. **Merged** ~07:25 IST (replaced draft #128). Claude review: pass, no findings.
- #135 Exam and job form pages, and their hub (claude/exam-pages; replaced green draft #133): 6 generic pages + /exam-forms + home link. CI green, Claude review pass (no findings). **Waiting for Kalpit's Code Owners approval**, then merge (squash). Touches scripts/build.ts and the home page file in src/site (Code Owners): **needs Kalpit's approval to merge**.
- 06:55 IST: resumed after the usage limit. #131 is the audit agent's; not touched.
- #134 On phones the result stamp sits above "Your result" (claude/exam-mobile-stamp). Mobile pass at 360 px on the 4 Popular tools: no sideways scroll, no small tap targets; the only clear problem was the stamp covering the result heading. **Merged** as #136 (~07:55 IST; replaced green draft #134). Claude review pass.

## How "ready" works here
REST can't turn a draft into a ready PR (that is GraphQL, which this session can't use). So: draft PR until CI is green, then close it and open the same branch again as a ready PR. The Claude review runs once, on the ready one.

## Needs Kalpit
- Approve the exam pages PR (scripts/build.ts adds the pages; the home page file adds the home link). Both are Code Owners files.
- To add SSC/UPSC/IBPS/NEET pages: allow their official sites in a session's network settings so the sizes can be checked on the notices.

## Left / ideas (08:00 IST)
- Exam-specific pages (SSC, UPSC, IBPS, NEET): need their official sites reachable to verify; add as FormPage entries with `source` in src/site/forms.ts once checked. No other file needs to change.
- Per-page social pictures: each form page now uses the shared og.png. A picture per page needs layout.ts (Code Owners) to take an image path.
- A "minimum size" option for Compress image (forms with 10 to 20 KB ranges): the signature page explains the manual fix for now.

## Morning (16 Dec, with Kalpit)
- #135 merged into develop (Kalpit approved).
- Checkpoint PR #137 (develop -> main) opened. RED until the Mac audit and a phone check; waits on Kalpit.
- Switch Karle: #196 merged; #198 conflict fixed (kept both e2e tests), merged, deploy and smoke passed.
