#!/usr/bin/env bash
# Deep audit with Gemini 4 Hydrogen through agy (Antigravity CLI).
# Runs on Kalpit's Mac, started by a local Claude thread. Read-only: agy gets no write or skip-permission flags.
#
# Usage:
#   scripts/audit.sh              # audit the whole repo at HEAD
#   scripts/audit.sh --pr 42      # review one PR's diff instead (fallback when the free API quota is used up)
#
# Output: docs/reviews/<date>-audit.md (or docs/reviews/<date>-pr-<n>-review.md with --pr)
# Exit:   0 pass, 2 open P0/P1 findings, 1 audit could not run.
#
# Needs: agy (signed in once interactively), jq, git. Optional: gh (only for --pr).
# Not tested yet: run it once by hand on the Mac before relying on it.

set -euo pipefail

MODEL="${AUDIT_MODEL:-gemini-4-hydrogen}"   # check the exact slug with: agy models
TIMEOUT="${AUDIT_TIMEOUT:-60m}"
ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

PROMPT_FILE="docs/reviews/AUDIT-PROMPT.md"
SCHEMA_FILE="docs/reviews/findings-schema.json"
DATE="$(date +%Y-%m-%d)"
PR=""

if [[ "${1:-}" == "--pr" ]]; then
  PR="${2:?usage: scripts/audit.sh --pr <number>}"
  [[ "$PR" =~ ^[0-9]+$ ]] || { echo "PR must be a number" >&2; exit 1; }
fi

for cmd in agy jq git; do
  command -v "$cmd" >/dev/null || { echo "Missing: $cmd" >&2; exit 1; }
done
[[ -f "$PROMPT_FILE" && -f "$SCHEMA_FILE" ]] || { echo "Missing $PROMPT_FILE or $SCHEMA_FILE" >&2; exit 1; }

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Working tree has uncommitted changes. Commit or stash them first, so the audit matches a real commit." >&2
  exit 1
fi

COMMIT="$(git rev-parse --short HEAD)"

# The prompt is everything after the first '---' line of AUDIT-PROMPT.md.
PROMPT="$(awk 'f{print} /^---$/{f=1}' "$PROMPT_FILE")"
[[ -n "$PROMPT" ]] || { echo "Prompt is empty: check the '---' line in $PROMPT_FILE" >&2; exit 1; }

if [[ -n "$PR" ]]; then
  command -v gh >/dev/null || { echo "Missing: gh (needed for --pr)" >&2; exit 1; }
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
trap 'rm -f "$RAW"' EXIT

# Headless, read-only. No --dangerously-skip-permissions: tool requests that need approval are soft-denied.
if ! agy -p "$PROMPT" \
      --model "$MODEL" \
      --output-format json \
      --json-schema "$SCHEMA_FILE" \
      --sandbox \
      --print-timeout "$TIMEOUT" > "$RAW"; then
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
if [[ "$BLOCKING" -gt 0 ]]; then
  echo "Open P0/P1 findings: $BLOCKING" >&2
  exit 2
fi
