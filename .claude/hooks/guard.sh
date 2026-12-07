#!/usr/bin/env bash
# PreToolUse hook for Bash: blocks commands that only Kalpit may run (AGENTS.md rule 1). Cheap extra cover;
# GitHub permissions and rulesets are the real limit. Exit 2 = block, with the reason shown to the agent.
cmd="$(jq -r '.tool_input.command // empty')"
block() { echo "Blocked by .claude/hooks/guard.sh: $1. Ask Kalpit." >&2; exit 2; }
grep -qE 'pending_deployments|/environments' <<<"$cmd" && block "deploy approvals and environments are Kalpit's"
grep -qE 'rulesets|branches/[^ ]*/protection|/collaborators|/pages|/actions/secrets|/actions/variables' <<<"$cmd" && block "repo settings are Kalpit's"
grep -qE 'gh +api +graphql|gh +auth +token|gh +auth +(login|refresh|switch)' <<<"$cmd" && block "no GraphQL or token commands"
grep -qE 'git +push[^|;&]*(:|\s)(refs/heads/)?main(\s|$)' <<<"$cmd" && block "never push to main"
grep -qE '(curl|wget)[^|;&]*api\.github\.com' <<<"$cmd" && block "use gh for GitHub, not curl"
exit 0
