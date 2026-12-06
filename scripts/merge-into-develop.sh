#!/usr/bin/env bash
# The only way agents merge a PR (AGENTS.md "Branches and merging"). It merges into `develop` and nothing else.
# Raw merge commands stay denied in .claude/settings.json, because a command cannot say which branch it merges into.
#
# Usage: scripts/merge-into-develop.sh <pr-number>
#
# Merges (Squash) only when:
#   - this script is the same as the copy on origin/develop (an edited copy on a branch refuses to run);
#   - the PR's base branch is `develop` and its head branch is not `main` or `develop`;
#   - it is open, not a draft, from this repo, and GitHub says it can merge cleanly;
#   - it does not change .github/workflows/** (GitHub runs a PR's own workflow files, so such a PR could
#     rewrite the checks that judge it): Kalpit merges those himself;
#   - every required check below has a completed, successful GitHub Actions run on the current head commit,
#     and no check run on that commit failed or is still running;
#   - the Claude subagent review verdict for that head commit is posted on the PR as a comment starting with
#     <!-- desk-claude-review sha=<head> verdict=pass -->;
#   - no review dispute on it was settled by Neon (the review check's comment says so): those wait for Kalpit.
# GitHub merges only that exact head commit (sha), so a push after the checks cannot slip in.
#
# This file is protected (scripts/review/protected.ts).

set -euo pipefail

REPO="${DESK_REPO:-kalpitt/desk}"
PR="${1:?usage: scripts/merge-into-develop.sh <pr-number>}"
[[ "$PR" =~ ^[0-9]+$ ]] || { echo "PR must be a number" >&2; exit 1; }

REQUIRED=(
  "Build, types and unit tests"
  "Browser tests (chromium)"
  "Browser tests (firefox)"
  "Browser tests (webkit)"
  "Browser tests (mobile-chromium)"
  "Browser tests (low-memory)"
  "Lighthouse, Impeccable and Vale"
  "Dependency audit"
  "Hydrogen review"
  "Protected files review"
)

fail() { echo "Not merged: $*" >&2; exit 1; }

# Run only the reviewed copy of this script: an agent's branch must not be able to loosen it.
SELF_DIR="$(cd "$(dirname "$0")" && pwd)"
git -C "$SELF_DIR" fetch -q origin develop || fail "could not fetch origin/develop."
git -C "$SELF_DIR" show origin/develop:scripts/merge-into-develop.sh 2>/dev/null | cmp -s - "$0" \
  || fail "this copy of scripts/merge-into-develop.sh differs from origin/develop (or develop has none yet)."

PRJSON="$(gh api "repos/$REPO/pulls/$PR")"
field() { jq -r "$1" <<<"$PRJSON"; }

BASE="$(field .base.ref)"
HEAD_REF="$(field .head.ref)"
HEAD_SHA="$(field .head.sha)"
HEAD_REPO="$(field .head.repo.full_name)"
STATE="$(field .state)"
DRAFT="$(field .draft)"
MERGEABLE="$(field .mergeable)"

[[ "$BASE" == "develop" ]] || fail "PR #$PR goes into '$BASE'. This script merges into develop only. Only Kalpit merges into main."
[[ "$HEAD_REF" != "main" && "$HEAD_REF" != "develop" ]] || fail "the PR's head branch is '$HEAD_REF'."
[[ "$HEAD_REPO" == "$REPO" ]] || fail "the PR comes from a fork ($HEAD_REPO)."
[[ "$STATE" == "open" ]] || fail "PR #$PR is $STATE."
[[ "$DRAFT" == "false" ]] || fail "PR #$PR is a draft."
[[ "$MERGEABLE" == "true" ]] || fail "GitHub says PR #$PR cannot merge cleanly yet (mergeable: $MERGEABLE). Merge develop into the branch, or wait a minute and try again."
[[ "$HEAD_SHA" =~ ^[0-9a-f]{40}$ ]] || fail "could not read the head commit."

# Files changed by the PR (paged; GitHub lists at most 3000).
WORKFLOWS=""
for page in $(seq 1 30); do
  NAMES="$(gh api "repos/$REPO/pulls/$PR/files?per_page=100&page=$page" --jq '.[] | .filename, (.previous_filename // empty)')"
  [[ -z "$NAMES" ]] && break
  WORKFLOWS+="$(grep -E '^\.github/workflows/' <<<"$NAMES" || true)"
done
[[ -z "$WORKFLOWS" ]] || fail "PR #$PR changes workflow files, which could change the checks that judge it. Kalpit merges this one himself:
$WORKFLOWS"

RUNS="$(gh api "repos/$REPO/commits/$HEAD_SHA/check-runs?per_page=100")"
TOTAL="$(jq '.total_count' <<<"$RUNS")"
[[ "$TOTAL" -le 100 ]] || fail "more than 100 check runs on $HEAD_SHA; check them by hand."

BAD="$(jq -r '.check_runs[] | select(.status != "completed" or (.conclusion != "success" and .conclusion != "skipped" and .conclusion != "neutral")) | "\(.name): \(.status) \(.conclusion // "")"' <<<"$RUNS")"
[[ -z "$BAD" ]] || fail "these checks on ${HEAD_SHA:0:7} are not green:
$BAD"

for name in "${REQUIRED[@]}"; do
  OK="$(jq --arg n "$name" '[.check_runs[] | select(.name == $n and .app.slug == "github-actions" and .status == "completed" and .conclusion == "success")] | length' <<<"$RUNS")"
  [[ "$OK" -ge 1 ]] || fail "required check '$name' has no successful GitHub Actions run on ${HEAD_SHA:0:7}."
done

# The Claude subagent review verdict for this exact head commit, posted by the agents' account (kalpitt).
# The repo is public, so a comment from anyone else does not count.
MARK="<!-- desk-claude-review sha=$HEAD_SHA verdict=pass -->"
FOUND=""
for page in $(seq 1 30); do
  BODIES="$(gh api "repos/$REPO/issues/$PR/comments?per_page=100&page=$page" --jq '.[] | select(.user.login == "kalpitt") | .body | split("\n")[0]')"
  [[ -z "$BODIES" ]] && break
  if grep -qxF -- "$MARK" <<<"$BODIES"; then FOUND=1; break; fi
done
[[ -n "$FOUND" ]] || fail "no Claude subagent review verdict for ${HEAD_SHA:0:7}. Run the review and post a comment whose first line is: $MARK"

# A review dispute settled by Neon: Kalpit decides how that PR merges (its check also stays red). The review check leaves an annotation
# titled desk-needs-kalpit-merge on its check run, which only GitHub Actions can write. The marker line in the
# workflow's PR comment is checked too, but anyone with write access can edit a comment, so it is not enough.
# Every attempt of every check run on this commit (filter=all), not only the latest: once a run has said so,
# no later run can take it back, whatever happens to the PR comments.
ALL_IDS=""
for page in $(seq 1 30); do
  PAGE_RUNS="$(gh api "repos/$REPO/commits/$HEAD_SHA/check-runs?filter=all&per_page=100&page=$page")" \
    || fail "could not list the check runs of ${HEAD_SHA:0:7}."
  [[ "$(jq '.check_runs | length' <<<"$PAGE_RUNS")" == "0" ]] && break
  ALL_IDS+="$(jq -r '.check_runs[] | select(.app.slug == "github-actions") | .id' <<<"$PAGE_RUNS")"$'\n'
done
for id in $ALL_IDS; do
  NOTES="$(gh api "repos/$REPO/check-runs/$id/annotations?per_page=100" --jq '.[].title // empty')" \
    || fail "could not read the annotations of check run $id."
  if grep -qxF -- "desk-needs-kalpit-merge" <<<"$NOTES"; then
    fail "a review dispute on PR #$PR was settled by Neon. Kalpit decides how this one merges."
  fi
done
for page in $(seq 1 30); do
  PAGE="$(gh api "repos/$REPO/issues/$PR/comments?per_page=100&page=$page")"
  [[ "$(jq 'length' <<<"$PAGE")" == "0" ]] && break
  if jq -r '.[] | select(.user.login == "github-actions[bot]") | .body' <<<"$PAGE" | grep -qF -- "<!-- desk-needs-kalpit-merge -->"; then
    fail "a review dispute on PR #$PR was settled by Neon. Kalpit decides how this one merges."
  fi
done

# Check the base again just before merging, so a base change after the first read cannot redirect the merge.
[[ "$(gh api "repos/$REPO/pulls/$PR" --jq '.base.ref + " " + .head.sha')" == "develop $HEAD_SHA" ]] \
  || fail "the PR's base or head changed while checking. Run the script again."

TITLE="$(field .title) (#$PR)"
gh api -X PUT "repos/$REPO/pulls/$PR/merge" -f merge_method=squash -f sha="$HEAD_SHA" -f commit_title="$TITLE" --jq '"Merged PR #'"$PR"' into develop as \(.sha)"'
