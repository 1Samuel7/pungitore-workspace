#!/usr/bin/env bash
# Hard Rule: never commit to main.
#
# PreToolUse hook on Bash. Denies a `git commit` when the checked-out branch is
# main or master. Any internal failure allows the call through.
set -uo pipefail

HOOK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=hook-field.sh
. "$HOOK_DIR/hook-field.sh"
hook_input_init

# The toggle is read from the plugin's configuration, not from an argument.
toggle="$("$HOOK_DIR/toggle.sh" noCommitToMain 2>/dev/null || echo true)"
case "$toggle" in
  false | 0 | off | no) exit 0 ;;
esac

command_line="$(hook_field tool_input.command)"
[ -n "$command_line" ] || exit 0

# Only `git commit` is in scope. Pushing to main is a different question and is
# not covered by this rule.
if ! printf '%s' "$command_line" | grep -Eq '(^|[^[:alnum:]_-])git[[:space:]]+(-[^[:space:]]+[[:space:]]+)*commit([^[:alnum:]_-]|$)'; then
  exit 0
fi

# `cwd` is where Claude is working now; CLAUDE_PROJECT_DIR is where the
# session started. The branch that matters is the one in the working directory.
workdir="$(hook_field cwd)"
[ -n "$workdir" ] || workdir="${CLAUDE_PROJECT_DIR:-$PWD}"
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
