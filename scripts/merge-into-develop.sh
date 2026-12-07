#!/usr/bin/env bash
# The way agents merge a PR (AGENTS.md "How to work"). GitHub's rulesets enforce the required checks,
# Kalpit's approval on protected files (CODEOWNERS) and on main; this script adds what they cannot say:
#   - it runs only as the copy on origin/develop, so a branch cannot loosen it;
#   - into develop: squash, never a PR that changes .github/workflows/** (Kalpit merges those);
#   - into main: only the develop -> main checkpoint PR, only after Kalpit approved this exact head commit;
#   - never while any check on the head commit failed or is still running;
#   - GitHub merges only that exact head commit (sha), so a later push cannot slip in.
# Usage: scripts/merge-into-develop.sh <pr-number>
set -euo pipefail

REPO="${DESK_REPO:-kalpitt/desk}"
OWNER="kalpitt"
PR="${1:?usage: scripts/merge-into-develop.sh <pr-number>}"
[[ "$PR" =~ ^[0-9]+$ ]] || { echo "PR must be a number" >&2; exit 1; }
fail() { echo "Not merged: $*" >&2; exit 1; }

SELF_DIR="$(cd "$(dirname "$0")" && pwd)"
git -C "$SELF_DIR" fetch -q origin develop || fail "could not fetch origin/develop."
git -C "$SELF_DIR" show origin/develop:scripts/merge-into-develop.sh 2>/dev/null | cmp -s - "$0" \
  || fail "this copy of scripts/merge-into-develop.sh differs from origin/develop."

PRJSON="$(gh api "repos/$REPO/pulls/$PR")"
field() { jq -r "$1" <<<"$PRJSON"; }
BASE="$(field .base.ref)"; HEAD_REF="$(field .head.ref)"; HEAD_SHA="$(field .head.sha)"
[[ "$(field .head.repo.full_name)" == "$REPO" ]] || fail "the PR comes from a fork."
[[ "$(field .state)" == "open" && "$(field .draft)" == "false" ]] || fail "PR #$PR is closed or a draft."
[[ "$HEAD_SHA" =~ ^[0-9a-f]{40}$ ]] || fail "could not read the head commit."

if [[ "$BASE" == "develop" ]]; then
  METHOD=squash
  [[ "$HEAD_REF" != "main" ]] || fail "main never merges into develop this way."
  FILES="$(gh api --paginate "repos/$REPO/pulls/$PR/files?per_page=100" --jq '.[] | .filename, (.previous_filename // empty)')" \
    || fail "could not list the PR's files."
  WORKFLOWS="$(grep -E '^\.github/workflows/' <<<"$FILES" || true)"
  [[ -z "$WORKFLOWS" ]] || fail "the PR changes workflow files. Kalpit merges this one: $WORKFLOWS"
elif [[ "$BASE" == "main" ]]; then
  METHOD=merge
  [[ "$HEAD_REF" == "develop" ]] || fail "only the develop -> main checkpoint PR may merge into main."
  # Kalpit's latest review must be an approval of this exact commit. (While agents still use his account he is
  # the PR author and cannot approve, so this refuses and he merges the checkpoint himself.)
  LAST="$(gh api --paginate "repos/$REPO/pulls/$PR/reviews?per_page=100" --jq ".[] | select(.user.login == \"$OWNER\" and .state != \"COMMENTED\") | \"\(.state) \(.commit_id)\"" | tail -1)" \
    || fail "could not read the reviews."
  [[ "$LAST" == "APPROVED $HEAD_SHA" ]] || fail "Kalpit has not approved this checkpoint at ${HEAD_SHA:0:7}."
else
  fail "PR #$PR goes into '$BASE'."
fi

BAD="$(gh api --paginate "repos/$REPO/commits/$HEAD_SHA/check-runs?per_page=100" --jq '.check_runs[] | select(.status != "completed" or (.conclusion != "success" and .conclusion != "skipped" and .conclusion != "neutral")) | .name')" \
  || fail "could not read the checks."
[[ -z "$BAD" ]] || fail "these checks on ${HEAD_SHA:0:7} are not green: $BAD"

gh api -X PUT "repos/$REPO/pulls/$PR/merge" -f merge_method="$METHOD" -f sha="$HEAD_SHA" \
  -f commit_title="$(field .title) (#$PR)" --jq '"Merged PR #'"$PR"' into '"$BASE"' as \(.sha)"'
