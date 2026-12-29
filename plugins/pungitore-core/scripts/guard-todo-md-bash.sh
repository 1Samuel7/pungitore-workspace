#!/usr/bin/env bash
# Hard Rule: TODO.md changes only through the to-do tool — the Bash path.
#
# PreToolUse hook on Bash. Denies a command that writes TODO.md by hand:
# a redirection, `tee`, `sed -i`, `cp`, `mv`, `rm`, `truncate`, and the two
# git commands that name a path they write. Reading TODO.md is not writing
# it, so `grep TODO.md` and `cat TODO.md` are left alone.
#
# A command line that cannot be read is judged by what it plainly mentions
# (ADR-0026); any other internal failure allows the call through.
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

command_line="$(hook_field tool_input.command)"
[ -n "$command_line" ] || exit 0

targets="$("$PY" "$HOOK_DIR/_todo_writes.py" --file "$HOOK_JSON_FILE" 2>/dev/null || true)"
[ -n "$targets" ] || exit 0

reason="The command writes TODO.md by hand. Hard Rule: TODO.md is canonical and is changed through the to-do tool, so that the mirror Herdr's panel renders stays consistent."

# The reason goes into JSON, so the quotes and backslashes in it are escaped.
escaped="$(printf '%s' "$reason" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g')"

cat <<EOF
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"$escaped"}}
EOF
exit 0
