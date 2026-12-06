# Review findings and disputes

Decided by Kalpit on 6 Dec 2026. Hydrogen (API or agy) is a **second opinion, not the judge**. Nothing in the code changes just because Hydrogen said so.

## Rules for every finding

1. **Check before fixing.** Before changing code for a Hydrogen finding, confirm the problem is real in the code (read the lines, run or write a test). If it is real, fix it. If it is not, reply on the PR with the reason and move on.
2. **A pass is not proof.** Hydrogen saying "fine" does not make a change safe. Tests, the other checks and the Claude subagent review still have to pass.
3. **No loops.** After two review rounds on the same point, stop, write a short note on the PR and settle it as below.

## Settling a blocking finding you disagree with

A P0/P1 finding keeps its check red. If you believe it is wrong:

1. **A fresh Claude review decides first.** Start a new reviewer subagent that has not seen your reasoning. Give it the finding, the code and your reply, and ask: "Is this a real problem? Answer yes, no or unsure, with evidence." Its answer settles most disputes, with no help from Kalpit.
   - **Yes:** fix it.
   - **No,** and the finding is in the normal "Hydrogen review": post the resolution comment below with `"decided_by": "claude-review"`, then re-run the failed check.
   - **Unsure,** or the finding is in the **"Protected files review"**: go to Neon (step 2).
2. **Neon is the final judge** for disputes on protected files and for disputes a Claude review cannot settle with confidence.
   - Write a short dispute pack: `docs/reviews/dispute-pr-<number>.md`, using the template below. Commit it to the PR's branch (a docs-only change) and tell Kalpit in the thread.
   - Kalpit pastes it into the Gemini app (Neon) and pastes Neon's answer back on the PR as a comment.
   - Neon's answer settles the dispute. Still check any factual claim in it against the sources before acting: Neon was wrong on a few Phase 0 points.
   - If Neon says it is not a problem: post the resolution comment with `"decided_by": "neon"` and put the link to Kalpit's comment in the reason, then re-run the failed check.
   - **Kalpit merges that PR himself.** The review check's comment then says a dispute was settled by Neon, and `scripts/merge-into-develop.sh` refuses the PR.
3. **Only that PR waits.** Other work carries on.

What the check enforces:
- A Claude review can settle only findings on files that are not protected, in the normal review.
- A finding on a protected file (in either review) needs `"decided_by": "neon"`.
- Each resolution settles one finding: same file, the exact line first, else the nearest within 2 lines.

**What it cannot enforce:** every comment comes from the one GitHub account the agents share with Kalpit, so the check cannot tell who wrote `"neon"`, and it does not open the link. Writing `"neon"` without a real Neon answer is forbidden. The backstop is that a Neon-settled PR is never merged by an agent (the merge script refuses it), and every settled dispute is listed in the checkpoint readiness table.

A re-run calls Hydrogen again (if the API has quota), and it may report new findings. Those are new: check them like any other finding.

## The resolution comment

Post it from the agents' account (the one GitHub account the agents share with Kalpit). Its first line names the PR's **current head commit**; a new push needs a new comment.

````
<!-- desk-dispute sha=<head commit> -->
## Settled review dispute

```json
{
  "resolutions": [
    {
      "file": "src/tools/merge-pdf/worker.ts",
      "line": 42,
      "decided_by": "claude-review",
      "reason": "Plain words, at least 20 characters: why it is not a problem, and who decided (link)."
    }
  ]
}
```
````

The check treats a blocking finding as settled when a resolution names the same file and a line within 2 of the finding's line. It lists every settled finding in its PR comment, with who settled it. Never post a resolution for a dispute that was not settled as above.

## Dispute pack template (for Neon)

```
# Dispute: PR #<number>, <file>:<line>

## The change
<one paragraph in plain words, plus a link to the PR and the exact lines>

## Hydrogen's finding
<severity, problem and suggested fix, copied from the PR comment>

## The agent's reply
<why the agent thinks it is not a problem, with evidence: code, tests, docs>

## The Claude review's answer (if any)
<yes / no / unsure, and its reasoning>

## Question for Neon
Is Hydrogen's finding a real problem in this code? Answer "real" or "not real", with evidence from the files. Read the files in the repo, do not rely on this summary.
```
