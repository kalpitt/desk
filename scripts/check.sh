#!/usr/bin/env bash
# Every check to run before a push, in one command. Prints one line per step, and the output of a step that fails.
#
#   scripts/check.sh        everything, all browsers
#   scripts/check.sh fast   all but the browser tests
#
# CI (.github/workflows/ci.yml) keeps its own steps and also runs Lighthouse, Impeccable, Vale and the dependency audit.
set -uo pipefail
cd "$(git rev-parse --show-toplevel)"
WHAT="${1:-all}"
case "$WHAT" in all | fast) ;; *) echo "Usage: scripts/check.sh [fast]" >&2; exit 2 ;; esac

LOG="$(mktemp)"; trap 'rm -f "$LOG"' EXIT
step() { # name command...
  local name="$1" start=$SECONDS; shift
  if "$@" > "$LOG" 2>&1; then echo "ok    $name ($((SECONDS - start))s)"
  else echo "FAIL  $name"; cat "$LOG"; exit 1; fi
}

[ -d node_modules ] || step "install" npm ci --ignore-scripts
step "types" npx tsc --noEmit
step "unit tests" npx vitest run
step "build" node scripts/build.ts
for check in tool-tests facts no-ignores voice similarity licenses; do
  step "$check" node "scripts/checks/$check.ts"
done

if [ "$WHAT" = all ]; then
  # Cloud sandboxes have one Chromium, which does not match this Playwright, and no Firefox or WebKit.
  if [ -z "${PW_CHROMIUM_EXECUTABLE:-}" ] && [ -x /opt/pw-browsers/chromium ]; then
    export PW_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium
    step "browser tests (Chromium, phone, low memory)" npx playwright test --project=chromium --project=mobile-chromium --project=low-memory
    echo "NOT RUN  browser tests in Firefox and WebKit: not installed here. CI runs them."
  else
    step "browser tests" npx playwright test
  fi
fi
echo "Checks passed ($WHAT)."
