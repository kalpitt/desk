# Response to Neon's Phase 0 review

Neon's answer: [2026-12-06-neon-phase0.md](2026-12-06-neon-phase0.md). Checked on 6 Dec 2026 against primary sources, and by running Impeccable 4.13.2 and opening the font files. Nothing here is a decision. Kalpit decides.

Neon's answer did not follow the pack's format exactly and reviewed "newer decisions a–c" that are not in the repo. I treat (c) as Kalpit's current leaning, not a decision.

## 1. Where Neon was right and our docs were wrong (now fixed)

| Claim in our docs | What is true | Checked how | Fixed in |
| --- | --- | --- | --- |
| CVE-2025-48174 is an RGB-to-YUV overflow, medium | It is an integer overflow and **buffer overflow in `makeRoom` (stream.c)**. NVD scores it **9.1 Critical**; MITRE (the CNA) scores it 4.5 Medium. CVE-2025-48175 is the RGB-to-YUV one (4.5 Medium). Both fixed in libavif 1.3.0. | [OSV 48174](https://osv.dev/vulnerability/CVE-2025-48174), [OSV 48175](https://osv.dev/vulnerability/CVE-2025-48175), [Tenable (NVD 9.1)](https://www.tenable.com/cve/CVE-2025-48174) | libraries-and-licences.md, CHECKLIST.md #5 |
| Keeping Inter means turning off `overused-font` | Impeccable can allowlist **one value**: `npx impeccable ignores add-value overused-font Inter --reason "..."`. It writes `.impeccable/config.json`. I ran it: Inter passes, any other overused font (Roboto) still fails, with `--no-inline-ignores`. | Ran `impeccable@4.13.2` | platform-checks.md, SUMMARY.md, CHECKLIST.md #1 |
| Gemini structured output: `response_format` with `mime_type` and `schema` | Correct, plus `"type": "text"` inside `response_format`, on the Interactions API (`POST /v1beta/interactions`). The `Api-Revision` header Neon mentions was only needed before June 2026; the new schema is now the default. | [Interactions migration guide](https://aistudio.google.com/docs/interactions-breaking-changes-may-2026) | platform-checks.md |

The 9.1 score assumes a network attacker with no user action. In Desk the encoder runs inside a WASM sandbox on the user's own photo, so the real risk is low. But "we ship a library with a known Critical CVE" is a bad look for a "safe" portfolio, so the checklist recommendation for #5 changed (see section 3).

## 2. Where Neon was wrong or overstated

| Neon said | What is true |
| --- | --- |
| Replacement body font: "e.g. IBM Plex Sans or **Plus Jakarta Sans**" | **Plus Jakarta Sans is on Impeccable's overused list** and fails the same check (I ran it). IBM Plex Sans passes. Its Fontsource files have ₹ in `latin-ext` only and **no `tnum`** feature; Inter has both. Numbers use system monospace in our design, so missing `tnum` matters little. |
| agy `--sandbox` "silently has no effect" | True only where the OS has no sandbox (some Windows and Linux hosts). Kalpit's Mac has `sandbox-exec`, so it applies there. [Antigravity sandbox docs](https://antigravity.google/docs/sandbox?tab=cli) |
| HEIC fails on "~85% of users" | 85% is a global browser figure. The real split is by who has HEIC files: iPhone users on Safari (works) vs. people who copied iPhone photos to a Windows or Android device (fails). Direction is right, number is a guess. |
| "search-pages.md claims tools work offline" | It is one example sentence in a page template, not a plan claim. Still worth cutting until there is a Service Worker. |

## 3. Questions 1–17: Neon vs. our recommendation

Neon agreed with 11 of 17. Where it differed:

| # | Our rec | Neon | My view after checking |
| --- | --- | --- | --- |
| 1 | Keep Inter, rule off | Change font; if keeping Inter, allowlist Inter only | Our fact was wrong. Option A is now "allowlist Inter only", a narrower waiver. Rec A stays (updated text). If you prefer B, IBM Plex Sans passes; Plus Jakarta Sans does not. |
| 4 | A: native + WebCodecs + message | B: drop HEIC | Judgment call, facts unchanged. A custom HEIF parser is real work and easy to get wrong; native-only works on Safari only. I lean B for launch. Your call. |
| 5 | A: pin now, build later | Build AVIF ≥1.3.0 first, or ship without AVIF encoding | Rec **updated** because of the CVE correction: qpdf stays A; AVIF encoder: build libavif ≥1.3.0 before launch, or launch without AVIF encoding. |
| 7 | A: 1-day spike | B, spike only with hard stop | Small difference. Either way it waits until after Phase 1. |
| 8 | Add Sign + "Edit PDF" | Call it "Annotate PDF" | Agree: pdf-lib cannot edit existing text, so "Edit PDF" over-promises. |
| 16 | Yes to all four | (b) only on tool-specific text | Agree: shared ToolShell and privacy text would trip a raw 50% check. (a) must allowlist the Web Analytics beacon host (section 5). |

## 4. Merge model and reviews (Neon's "decisions a and b")

| Neon's point | Verdict | Proposed fix (needs Kalpit's yes) |
| --- | --- | --- |
| a1. Agents act as Kalpit, so GitHub cannot stop them merging into `main` | **Right**, and already stated in CHECKLIST.md and AGENTS.md | Add a GitHub **`production` Environment** on the deploy job: required reviewer Kalpit, deploy branch `main` only. Free on public repos ([GitHub docs](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)). Leave "prevent self-review" **off**: merges show as Kalpit, so it would block Kalpit. Honest limit: an agent with Kalpit's token could in theory approve through the API too, so this catches mistakes, not a determined agent. |
| a2. A PR to `develop` runs its own edited workflow files, so it can weaken CI and self-merge | **Right** | Only a second GitHub identity fixes this for real (CODEOWNERS needs an approver who is not the PR author, and Kalpit cannot approve PRs opened under his own account). Without one: the Claude and Hydrogen reviews treat any change to `.github/**`, `_headers`, `wrangler.jsonc`, `package.json` or `AGENTS.md` as P1, and such PRs wait for Kalpit. |
| a3. Post-launch workflow can't merge `main` back into `develop` (PR-only, squash-only, linear history) | **Right** | Fix when the post-launch workflow is built: have it open a PR into `develop` instead of pushing. Not needed before launch. |
| b1. Hydrogen spec says read-only token but also adds a label and posts comments | **Right**: our spec contradicts itself | Give the job `contents: read`, `pull-requests: write`, `issues: write`, still on `pull_request` (never `pull_request_target`). Noted in HYDROGEN-PR-REVIEW.md. |
| b2. Quota runs out → required check fails → a comment from the Mac can't turn it green → PR stuck | **Right**: our spec left this to Phase 1 | Simplest: paid tier with a monthly **project spend cap** in AI Studio (exists since Mar 2026; ~10 min delay) ([Google](https://blog.google/innovation-and-ai/technology/developers-tools/more-control-over-gemini-api-costs/)). At $1.50 / $7.50 per 1M tokens, a 30k-token review costs about 7 cents. Paid tier also stops Google using the prompts. Alternative: the Mac thread posts a commit status under the required check name. |
| b3. `agy -p` hangs or prints nothing when run as a subprocess | **Right**: [#318](https://github.com/google-antigravity/antigravity-cli/issues/318) (hang, closed as "obsolete", later reports on 1.2.x) and [#76](https://github.com/google-antigravity/antigravity-cli/issues/76) (empty stdout with an open stdin pipe). `scripts/audit.sh` redirects stdout and inherits stdin, so it is exposed. | Change `audit.sh`: close stdin (`< /dev/null`), keep `--print-timeout`, and fall back to wrapping in `script` for a pseudo-terminal. Then live-test from a Claude thread on the Mac before Phase 1 (already checklist item 9). |

## 5. Neon's top risks, library changes and missing items

| Item | Verdict | Note |
| --- | --- | --- |
| Risk 3: phones run out of memory with no catchable error | Agree | Already in rule 6. Phase 1 should add memory-capped browser tests. |
| Risk 4: PDF compression breaks CMYK, transparency; Hindi conjuncts | Agree | Golden test files (CMYK, soft mask, JBIG2, श्री, ₹) fit rule 2 exactly. |
| Risk 5: egress test and CSP vs. Web Analytics beacon | Agree | Allow exactly `https://static.cloudflareinsights.com` in `script-src` (plus `connect-src 'self'`, or `cloudflareinsights.com` if embedded by hand) ([Cloudflare FAQ](https://developers.cloudflare.com/web-analytics/faq/)). The beacon cannot be version-pinned. |
| Drop `jose`, write ~20 lines | Agree | Our report already listed this as the alternative. |
| Missing 1–10 (deploy gate, rollback steps, live smoke test, `nosniff` / `Referrer-Policy` / `frame-ancestors` / `Permissions-Policy`, keyboard tests, offline claim, SHA-pinned actions + `npm ci --ignore-scripts` + audit, 3-browser tests, broken-file tests, `/licenses` check) | Agree with all | Each touches CI, headers or tests, so each needs Kalpit's yes. For 6, cut the offline line rather than build a Service Worker. |

## What changed in this PR

- `libraries-and-licences.md`: CVE-2025-48174 description and severity.
- `platform-checks.md`, `SUMMARY.md`: Impeccable per-value allowlist; Plus Jakarta Sans also fails; Gemini `"type": "text"`.
- `CHECKLIST.md`: #1 and #5 updated (marked), new questions N1–N4 from this review.
- `HYDROGEN-PR-REVIEW.md`: open-gap note on token permissions and quota.
- No change to AGENTS.md, scripts or plans. Those wait for Kalpit.
