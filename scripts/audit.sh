#!/usr/bin/env bash
# Deep audit with Gemini 4 Hydrogen through agy (Antigravity CLI).
# Runs on Kalpit's Mac, started by a local Claude thread. Read-only: agy gets no write or skip-permission flags.
#
# Usage:
#   scripts/audit.sh              # audit the whole repo at HEAD
#   scripts/audit.sh --pr 42      # review one PR's diff instead
#   scripts/audit.sh --pr 42 --post   # same, then post the result on the PR as advice (it gates nothing)
#
# Output: docs/reviews/<date>-audit.md (or docs/reviews/<date>-pr-<n>-review.md with --pr)
# Exit:   0 pass, 2 open P0/P1 findings, 1 audit could not run.
#
# Needs: agy (signed in once interactively), jq, git. Optional: gh (only for --pr).

set -euo pipefail

MODEL="${AUDIT_MODEL:-gemini-4-hydrogen-high}"   # agy's slug (agy models); the API model is gemini-4-hydrogen
TIMEOUT="${AUDIT_TIMEOUT:-60m}"
ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

PROMPT_FILE="docs/reviews/AUDIT-PROMPT.md"
SCHEMA_FILE="docs/reviews/findings-schema.json"
DATE="$(date +%Y-%m-%d)"
PR=""
POST=""

if [[ $# -gt 0 && "${1:-}" != "--pr" ]]; then
  echo "Unknown option: $1 (option after --pr <number>: --post)" >&2
  exit 1
fi
if [[ "${1:-}" == "--pr" ]]; then
  PR="${2:?usage: scripts/audit.sh --pr <number> [--post]}"
  [[ "$PR" =~ ^[0-9]+$ ]] || { echo "PR must be a number" >&2; exit 1; }
  for arg in "${@:3}"; do
    case "$arg" in
      --post) POST=1 ;;
      *) echo "Unknown option: $arg" >&2; exit 1 ;;
    esac
  done
fi

for cmd in agy jq git; do
  command -v "$cmd" >/dev/null || { echo "Missing: $cmd" >&2; exit 1; }
done
# The prompt and schema come from origin/develop, never from the checked-out branch, so a PR under review
# cannot judge itself with its own prompt.
git fetch -q origin develop || { echo "Could not fetch origin/develop" >&2; exit 1; }
PROMPT_SRC="$(git show "origin/develop:$PROMPT_FILE" 2>/dev/null)" || { echo "origin/develop has no $PROMPT_FILE" >&2; exit 1; }
SCHEMA_TMP="$(mktemp)"
git show "origin/develop:$SCHEMA_FILE" > "$SCHEMA_TMP" 2>/dev/null || { echo "origin/develop has no $SCHEMA_FILE" >&2; exit 1; }
SCHEMA_FILE="$SCHEMA_TMP"

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Working tree has uncommitted changes. Commit or stash them first, so the audit matches a real commit." >&2
  exit 1
fi

COMMIT="$(git rev-parse --short HEAD)"

# The prompt is everything after the first '---' line of AUDIT-PROMPT.md.
PROMPT="$(awk 'f{print} /^---$/{f=1}' <<<"$PROMPT_SRC")"
[[ -n "$PROMPT" ]] || { echo "Prompt is empty: check the '---' line in $PROMPT_FILE" >&2; exit 1; }

if [[ -n "$PR" ]]; then
  command -v gh >/dev/null || { echo "Missing: gh (needed for --pr)" >&2; exit 1; }
  HEAD_SHA="$(gh pr view "$PR" --json headRefOid --jq .headRefOid)"
  [[ "$HEAD_SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "Could not read the PR head commit" >&2; exit 1; }
  DIFF="$(gh pr diff "$PR")"
  PROMPT="$PROMPT

This run reviews only pull request #$PR. Report findings only for lines this diff adds or changes. The diff:

$DIFF"
  OUT="docs/reviews/${DATE}-pr-${PR}-review.md"
  TITLE="PR #$PR review"
else
  OUT="docs/reviews/${DATE}-audit.md"
  TITLE="Deep audit"
fi

RAW="$(mktemp)"
trap 'rm -f "$RAW" "$SCHEMA_TMP"' EXIT

# Headless, read-only. No --dangerously-skip-permissions: tool requests that need approval are soft-denied.
# stdin is closed: agy waits for input otherwise and the run hangs (agy issues #76 and #318).
if ! agy -p "$PROMPT" \
      --model "$MODEL" \
      --output-format json \
      --json-schema "$SCHEMA_FILE" \
      --sandbox \
      --print-timeout "$TIMEOUT" < /dev/null > "$RAW"; then
  echo "agy failed (see the message above). No audit written." >&2
  exit 1
fi

STATUS="$(jq -r '.status // empty' "$RAW")"
if [[ "$STATUS" != "SUCCESS" ]] || ! jq -e '.structured_output.verdict' "$RAW" >/dev/null; then
  echo "agy did not return a valid result (status: ${STATUS:-none}). No audit written." >&2
  jq -r '.error // empty' "$RAW" >&2 || true
  exit 1
fi

jq -r --arg title "$TITLE" --arg date "$DATE" --arg commit "$COMMIT" --arg model "$MODEL" \
  -f scripts/audit-render.jq "$RAW" > "$OUT"

echo "Wrote $OUT"

BLOCKING="$(jq '[.structured_output.findings[] | select(.severity == "P0" or .severity == "P1")] | length' "$RAW")"

if [[ -n "$POST" ]]; then
  BODY="$(mktemp)"
  {
    echo "## agy Hydrogen review of \`${HEAD_SHA:0:7}\` (advice, gates nothing)"
    echo
    echo "Reviewed on Kalpit's Mac with ${MODEL} through agy. Check each finding is real before acting on it."
    echo
    jq -r '.structured_output | (.summary + "\n"), (.findings[] | "- **\(.severity)** `\(.file):\(.line)` \(.problem) Fix: \(.fix)")' "$RAW"
  } > "$BODY"
  gh pr comment "$PR" --body-file "$BODY"
  rm -f "$BODY"
fi

if [[ "$BLOCKING" -gt 0 ]]; then
  echo "Open P0/P1 findings: $BLOCKING" >&2
  exit 2
fi
