#!/usr/bin/env bash
# The only way agents merge a PR (AGENTS.md "Branches and merging"). It merges into `develop` and nothing else.
# Raw merge commands stay denied in .claude/settings.json, because a command cannot say which branch it merges into.
#
# Usage: scripts/merge-into-develop.sh <pr-number>
#
# Merges (Squash) only when:
#   - the PR's base branch is `develop` and its head branch is not `main` or `develop`;
#   - it is open, not a draft, and GitHub says it can merge cleanly;
#   - every required check below has a completed, successful run on the PR's current head commit,
#     and no check run on that commit failed or is still running.
# GitHub merges only that exact head commit (sha), so a push after the checks cannot slip in.
# The Claude subagent review is the agent's own duty: post its verdict on the PR before running this.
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

PRJSON="$(gh api "repos/$REPO/pulls/$PR")"
field() { jq -r "$1" <<<"$PRJSON"; }

BASE="$(field .base.ref)"
HEAD_REF="$(field .head.ref)"
HEAD_SHA="$(field .head.sha)"
HEAD_REPO="$(field .head.repo.full_name)"
STATE="$(field .state)"
DRAFT="$(field .draft)"
MERGEABLE="$(field .mergeable)"

fail() { echo "Not merged: $*" >&2; exit 1; }

[[ "$BASE" == "develop" ]] || fail "PR #$PR goes into '$BASE'. This script merges into develop only. Only Kalpit merges into main."
[[ "$HEAD_REF" != "main" && "$HEAD_REF" != "develop" ]] || fail "the PR's head branch is '$HEAD_REF'."
[[ "$HEAD_REPO" == "$REPO" ]] || fail "the PR comes from a fork ($HEAD_REPO)."
[[ "$STATE" == "open" ]] || fail "PR #$PR is $STATE."
[[ "$DRAFT" == "false" ]] || fail "PR #$PR is a draft."
[[ "$MERGEABLE" == "true" ]] || fail "GitHub says PR #$PR cannot merge cleanly yet (mergeable: $MERGEABLE). Merge develop into the branch, or wait a minute and try again."
[[ "$HEAD_SHA" =~ ^[0-9a-f]{40}$ ]] || fail "could not read the head commit."

RUNS="$(gh api "repos/$REPO/commits/$HEAD_SHA/check-runs?per_page=100")"
TOTAL="$(jq '.total_count' <<<"$RUNS")"
[[ "$TOTAL" -le 100 ]] || fail "more than 100 check runs on $HEAD_SHA; check them by hand."

BAD="$(jq -r '.check_runs[] | select(.status != "completed" or (.conclusion != "success" and .conclusion != "skipped" and .conclusion != "neutral")) | "\(.name): \(.status) \(.conclusion // "")"' <<<"$RUNS")"
[[ -z "$BAD" ]] || fail "these checks on ${HEAD_SHA:0:7} are not green:
$BAD"

for name in "${REQUIRED[@]}"; do
  OK="$(jq --arg n "$name" '[.check_runs[] | select(.name == $n and .status == "completed" and .conclusion == "success")] | length' <<<"$RUNS")"
  [[ "$OK" -ge 1 ]] || fail "required check '$name' has no successful run on ${HEAD_SHA:0:7}."
done

TITLE="$(field .title) (#$PR)"
gh api -X PUT "repos/$REPO/pulls/$PR/merge" -f merge_method=squash -f sha="$HEAD_SHA" -f commit_title="$TITLE" --jq '"Merged PR #'"$PR"' into develop as \(.sha)"'
