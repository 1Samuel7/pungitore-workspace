#!/usr/bin/env bash
# Hard Rule: TODO.md changes only through the to-do tool.
#
# PreToolUse hook on Write/Edit. The to-do tool writes TODO.md itself, over
# Bash, so this hook never sees its writes. Any internal failure allows the
# call through.
set -uo pipefail

HOOK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=hook-field.sh
. "$HOOK_DIR/hook-field.sh"
hook_input_init

# The toggle is read from the plugin's configuration, not from an argument.
toggle="$("$HOOK_DIR/toggle.sh" todoMdThroughTool 2>/dev/null || echo true)"
case "$toggle" in
  false | 0 | off | no) exit 0 ;;
esac

target="$(hook_field tool_input.file_path)"
[ -n "$target" ] || exit 0

base="$(basename "$target")"
[ "$base" = "TODO.md" ] || exit 0

reason="TODO.md is canonical and is written by the to-do tool, not by hand. Hard Rule: change it through the to-do tool so the mirror stays consistent."

cat <<EOF
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"$reason"}}
EOF
exit 0
