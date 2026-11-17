#!/usr/bin/env bash
# Hard Rule: a turn may not end until typecheck and tests pass.
#
# Stop hook. Exits 2 to keep the turn alive when verification fails.
#
# Two deliberate escapes:
#   - when the working tree is clean there is nothing this session changed to
#     verify;
#   - when `stop_hook_active` is set Claude Code is already continuing because
#     of an earlier block, so allowing the turn to end keeps the rule from
#     looping until the block cap is reached.
#
# A project with no discoverable verify command is not a failing project.
set -uo pipefail

HOOK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# The toggle arrives as the first argument, substituted from ${user_config.*}.
# An empty argument means the rule is on: the manifest's default is true.
toggle="$(printf '%s' "${1:-}" | tr '[:upper:]' '[:lower:]')"
case "$toggle" in
  false | 0 | off | no) exit 0 ;;
esac

active="$("$HOOK_DIR/_hook_input.py" stop_hook_active 2>/dev/null || true)"
[ "$active" = "true" ] && exit 0

workdir="${CLAUDE_PROJECT_DIR:-$PWD}"
cd "$workdir" 2>/dev/null || exit 0

if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  changes="$(git status --porcelain 2>/dev/null | grep -c . || true)"
  [ "${changes:-0}" -eq 0 ] && exit 0
fi

output="$("$HOOK_DIR/verify.sh" 2>&1)"
status=$?

[ "$status" -eq 0 ] && exit 0

printf '%s\n' "$output" >&2
cat >&2 <<'EOF'
Hard Rule: typecheck and tests must pass before this turn ends. Fix the failure above and try again. If the failure is unrelated to your changes, say so explicitly and say what you ran instead.
EOF
exit 2
