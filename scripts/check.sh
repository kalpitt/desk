#!/usr/bin/env bash
# Every check to run before a push, in one command. Prints one line per step, and the output of a step that fails.
#
#   scripts/check.sh        everything, in every browser installed here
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

[ node_modules/.package-lock.json -nt package-lock.json ] || step "install" npm ci --ignore-scripts
step "types" npx tsc --noEmit
step "unit tests" npx vitest run
step "build" node scripts/build.ts
for check in tool-tests facts no-ignores voice similarity licenses; do
  step "$check" node "scripts/checks/$check.ts"
done

NOT_RUN=""
if [ "$WHAT" = all ]; then
  # Cloud sandboxes have one Chromium, which does not match this Playwright, and no Firefox or WebKit.
  if [ -z "${PW_CHROMIUM_EXECUTABLE:-}" ] && [ -x /opt/pw-browsers/chromium ]; then
    export PW_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium
  fi
  projects=(--project=chromium --project=mobile-chromium --project=low-memory)
  for browser in firefox webkit; do
    if node -e "process.exit(require('fs').existsSync(require('@playwright/test').$browser.executablePath()) ? 0 : 1)"; then
      projects+=("--project=$browser")
    else NOT_RUN="$NOT_RUN $browser"; fi
  done
  step "browser tests" npx playwright test "${projects[@]}"
else NOT_RUN=" all browser tests"
fi
if [ -n "$NOT_RUN" ]; then echo "Checks passed, except NOT RUN:$NOT_RUN. CI runs them."; else echo "All checks passed."; fi
