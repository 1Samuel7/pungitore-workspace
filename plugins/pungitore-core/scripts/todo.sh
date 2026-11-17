#!/usr/bin/env bash
# todo.sh — the to-do tool. The only sanctioned way to change TODO.md.
#
#   todo.sh list              open items, in file order
#   todo.sh add "<text>"      append an open item
#   todo.sh done "<text>"     mark the matching item done
#   todo.sh remove "<text>"   delete the matching item
#
# TODO.md in the project root is canonical (ADR-0005). Editing it by hand is
# blocked by a Hard Rule, because the to-do tool is what keeps the mirror that
# Herdr's panel renders consistent.
set -uo pipefail

workdir="${CLAUDE_PROJECT_DIR:-$PWD}"
todo="$workdir/TODO.md"

usage() {
  cat >&2 <<'EOF'
usage: todo.sh list | add "<text>" | done "<text>" | remove "<text>"
EOF
  exit 2
}

[ "${1:-}" = "" ] && usage

command="$1"
shift

case "$command" in
  list)
    [ -f "$todo" ] || { echo "no TODO.md in $workdir"; exit 0; }
    grep -nE '^[[:space:]]*[-*][[:space:]]+\[ \]' "$todo" || echo "(no open items)"
    ;;

  add)
    [ "${1:-}" = "" ] && usage
    [ -f "$todo" ] || printf '# To-do\n\n' > "$todo"
    printf -- '- [ ] %s\n' "$1" >> "$todo"
    echo "added: $1"
    ;;

  done)
    [ "${1:-}" = "" ] && usage
    [ -f "$todo" ] || { echo "no TODO.md in $workdir"; exit 1; }
    if ! grep -qF -- "- [ ] $1" "$todo"; then
      echo "not found: $1" >&2
      exit 1
    fi
    awk -v needle="$1" '
      !flipped && index($0, "- [ ] " needle) > 0 {
        sub("- \\[ \\]", "- [x]", $0)
        flipped = 1
      }
      { print }
    ' "$todo" > "$todo.tmp" && mv "$todo.tmp" "$todo"
    echo "done: $1"
    ;;

  remove)
    [ "${1:-}" = "" ] && usage
    [ -f "$todo" ] || { echo "no TODO.md in $workdir"; exit 1; }
    if ! grep -qF -- "$1" "$todo"; then
      echo "not found: $1" >&2
      exit 1
    fi
    awk -v needle="$1" '
      !removed && index($0, needle) > 0 { removed = 1; next }
      { print }
    ' "$todo" > "$todo.tmp" && mv "$todo.tmp" "$todo"
    echo "removed: $1"
    ;;

  *)
    usage
    ;;
esac
