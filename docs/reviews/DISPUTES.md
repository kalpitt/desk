# Review findings and disputes

Decided by Kalpit on 6 Dec 2026. Hydrogen (API or agy) is a **second opinion, not the judge**. Nothing in the code changes just because Hydrogen said so.

## Rules for every finding

1. **Check before fixing.** Before changing code for a Hydrogen finding, confirm the problem is real in the code (read the lines, run or write a test). If it is real, fix it. If it is not, reply on the PR with the reason and move on.
2. **A pass is not proof.** Hydrogen saying "fine" does not make a change safe. Tests, the other checks and the Claude subagent review still have to pass.
3. **No loops.** After two review rounds on the same point, stop, write a short note on the PR and settle it as below.

## Settling a blocking finding you disagree with

A P0/P1 finding keeps its check red. If you believe it is wrong:

1. **Check it with a fresh Claude review first.** Start a new reviewer subagent that has not seen your reasoning. Give it the finding and the code, and ask: "Is this a real problem? Answer yes, no or unsure, with evidence." If it says yes or unsure, fix the finding. This step only stops weak disputes: it turns nothing green, because a subagent posts from the same account as you and the check cannot tell who wrote what.
2. **The reviewer re-judges.** Post the dispute comment below, then re-run the failed check (`gh api -X POST repos/kalpitt/desk/actions/jobs/<job id>/rerun`). The check sends the finding, your reason and the code back to Hydrogen. The finding clears only if Hydrogen withdraws it. Through the API, that answer comes from inside the CI run, so no agent can write it. If the API has no quota, the PR is queued for agy on the Mac, which re-judges the same way; its answer is posted from the shared account, so it is trusted exactly as much as any agy review (see the limits below).
3. **Neon is the final judge** when Hydrogen keeps the finding and you still think it is wrong, and for every dispute in the "Protected files review" or on a protected file (there the reviewer's withdrawal does not count).
   - Write a short dispute pack: `docs/reviews/dispute-pr-<number>.md`, using the template below. Commit it to the PR's branch (a docs-only change) and tell Kalpit in the thread.
   - Kalpit pastes it into the Gemini app (Neon) and pastes Neon's answer back on the PR as a comment.
   - Check any factual claim in Neon's answer against the sources before acting: Neon was wrong on a few Phase 0 points.
   - If Neon says it is not a problem: post a dispute comment with `"decided_by": "neon"` and the link to Kalpit's comment in the reason, then re-run the check.
   - **The check stays red, and Kalpit decides how that PR merges.** The check cannot prove a `"neon"` comment came from Kalpit (the agents share his account), so a Neon-settled dispute never turns a required check green. `scripts/merge-into-develop.sh` refuses it too. Today the rulesets have no bypass, so such a PR waits until Kalpit chooses a way through (a verifiable Neon OK that only he can set is planned as a workflow change he merges).
4. **Only that PR waits.** Other work carries on. One dispute round with Hydrogen per finding: if it keeps the finding, go to Neon or fix it, do not dispute again.

What the check enforces:
- A dispute on its own changes nothing. A re-run of the same commit keeps every blocking finding it recorded before, unless the reviewer explicitly withdraws a disputed one. Re-running until the finding is simply not mentioned does not work, and neither does re-running until the quota runs out: a run that cannot review keeps the record.
- The record sits in the check's own PR comment, signed with a key only the CI job has. If its signature does not match (an edited record), the check stays red until Kalpit looks. Removing or replacing the record is covered under the limits below. Once Neon settles a dispute, the record keeps "waiting for Kalpit" for every later run of that commit, even if the dispute comment is deleted.
- "Waiting for Kalpit" is also left as an annotation on the check run, which only GitHub Actions can write. The merge script reads it from every run of that commit, so no later run and no comment edit can take it back.
- The reviewer can withdraw only findings in the normal "Hydrogen review" on files that are not protected, and only ones that were disputed. If the same run reports the finding again, it stays.
- A finding on a protected file, or in the protected files review, clears only with `"decided_by": "neon"`.
- Each dispute matches one finding: same file, the exact line first, else the nearest within 2 lines.

**What it cannot enforce:**
- Every comment comes from the one GitHub account the agents share with Kalpit, so the check cannot tell who wrote `"neon"`, and it does not open the link. Writing `"neon"` without a real Neon answer is forbidden. The backstop: a Neon-settled dispute keeps the check red, the merge script refuses the PR, and every settled dispute is listed in the checkpoint readiness table.
- agy reviews are posted from the same account, so an agy re-judgement is trusted as much as any agy review: only the Mac thread posts them. This is the same trust the whole agy fallback already rests on (a forged agy review of a new commit would pass too).
- agy on the Mac reads the record without checking its signature (there is no key on the Mac). The check verifies it again when it runs.
- Deleting the check's comment, removing the record from it, or pushing a new commit gets a fresh review of the blocking findings (the Neon flag stays, see above). So does pasting back an older signed record of the same commit from the comment's edit history. All of these are forbidden as ways to get a different answer: fix the code, or dispute as above. Closing this fully needs the check to read its own earlier runs, which needs a workflow permission change (`checks: read`) that only Kalpit can merge.

## The dispute comment

Post it from the agents' account (the one GitHub account the agents share with Kalpit). Its first line names the PR's **current head commit**; a new push needs a new comment.

````
<!-- desk-dispute sha=<head commit> -->
## Review dispute

```json
{
  "disputes": [
    {
      "file": "src/tools/merge-pdf/worker.ts",
      "line": 42,
      "reason": "Plain words, at least 20 characters: why it is not a problem, with evidence (code, test, link)."
    }
  ]
}
```
````

For a dispute Neon settled, add `"decided_by": "neon"` to the entry. The check lists every withdrawn or settled finding in its PR comment, with who settled it, and lists the disputes Hydrogen did not accept. Never post a dispute you have not checked as in step 1.

## Dispute pack template (for Neon)

```
# Dispute: PR #<number>, <file>:<line>

## The change
<one paragraph in plain words, plus a link to the PR and the exact lines>

## Hydrogen's finding
<severity, problem and suggested fix, copied from the PR comment>

## The agent's reply
<why the agent thinks it is not a problem, with evidence: code, tests, docs>

## Hydrogen's answer to the dispute
<copied from the check's comment: it kept the finding>

## Question for Neon
Is Hydrogen's finding a real problem in this code? Answer "real" or "not real", with evidence from the files. Read the files in the repo, do not rely on this summary.
```
