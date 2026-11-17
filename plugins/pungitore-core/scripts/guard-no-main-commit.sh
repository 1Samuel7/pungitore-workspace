#!/usr/bin/env bash
# Hard Rule: never commit to main.
#
# PreToolUse hook on Bash. Denies a `git commit` when the checked-out branch is
# main or master. Any internal failure allows the call through.
set -uo pipefail

HOOK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# The toggle arrives as the first argument, substituted from ${user_config.*}.
# An empty argument means the rule is on: the manifest's default is true.
toggle="$(printf '%s' "${1:-}" | tr '[:upper:]' '[:lower:]')"
case "$toggle" in
  false | 0 | off | no) exit 0 ;;
esac

command_line="$("$HOOK_DIR/_hook_input.py" tool_input.command 2>/dev/null || true)"
[ -n "$command_line" ] || exit 0

# Only `git commit` is in scope. Pushing to main is a different question and is
# not covered by this rule.
if ! printf '%s' "$command_line" | grep -Eq '(^|[^[:alnum:]_-])git[[:space:]]+(-[^[:space:]]+[[:space:]]+)*commit([^[:alnum:]_-]|$)'; then
  exit 0
fi

workdir="${CLAUDE_PROJECT_DIR:-$PWD}"
branch="$(git -C "$workdir" rev-parse --abbrev-ref HEAD 2>/dev/null || true)"

case "$branch" in
  main | master)
    reason="The current branch is '$branch'. Hard Rule: never commit to main. Create or switch to a feature branch and commit there."
    ;;
  *)
    exit 0
    ;;
esac

cat <<EOF
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"$reason"}}
EOF
exit 0
