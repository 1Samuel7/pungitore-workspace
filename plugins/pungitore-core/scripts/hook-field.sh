#!/usr/bin/env bash
# hook-field.sh — read fields out of the hook payload.
#
# The payload arrives once on stdin. A hook that needs two fields cannot read
# stdin twice: the second read gets nothing, and a rule that silently judges
# the wrong directory is worse than no rule at all. This caches the payload in
# a temporary file and reads every field from the cache.
#
#   . "$HOOK_DIR/hook-field.sh"
#   hook_input_init
#   command_line="$(hook_field tool_input.command)"
#   workdir="$(hook_field cwd)"
#
# A field that is absent prints nothing. A payload that is not JSON prints
# nothing for every field, so a hook that cannot read its input never blocks
# work.

HOOK_FIELD_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOOK_JSON_FILE=""
# The Python of this machine: python3 on Linux, python on Windows. The
# helpers are called through it rather than by their own shebang, because a
# shebang that says python3 is a shebang that does not work everywhere.
PY="$(command -v python3 2>/dev/null || command -v python 2>/dev/null || true)"


# Read stdin into the cache. Safe to call more than once; only the first call
# reads stdin.
hook_input_init() {
  [ -n "$HOOK_JSON_FILE" ] && return 0
  HOOK_JSON_FILE="$(mktemp "${TMPDIR:-/tmp}/pungitore-hook.XXXXXX" 2>/dev/null)" || return 1
  cat > "$HOOK_JSON_FILE" 2>/dev/null
  trap 'rm -f "$HOOK_JSON_FILE" 2>/dev/null' EXIT
}

# hook_field <path> — print one field, e.g. tool_input.file_path
hook_field() {
  [ -n "$HOOK_JSON_FILE" ] || return 0
  [ -n "$PY" ] || return 0
  "$PY" "$HOOK_FIELD_DIR/_hook_input.py" --file "$HOOK_JSON_FILE" "$1" 2>/dev/null || true
}
