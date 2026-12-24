#!/usr/bin/env bash
# todo.sh — the to-do tool. The only sanctioned way to change TODO.md.
#
#   todo.sh list                  open items, in file order
#   todo.sh add "<text>"          append an open item
#   todo.sh done "<text>"         mark the matching item done
#   todo.sh remove "<text>"       delete the matching item
#   todo.sh top "<text>"          make the matching item the first open one
#   todo.sh bottom "<text>"       make the matching item the last open one
#
#   todo.sh --project <dir> <verb> "<text>"    the same, in another project
#
# TODO.md in the project root is canonical (ADR-0005). Editing it by hand is
# blocked by a Hard Rule, because the to-do tool is what keeps the mirror that
# Herdr's panel renders consistent.
#
# The order of the items in the file is their priority: the first open item is
# the one to do next, and an item is moved into place deliberately (ADR-0034).
# A new item is appended at the bottom — it becomes the next one when it is
# promoted, not when it is written.
set -uo pipefail

PRIORITY_LINE="The first open item is the next one — the order of this file is its priority."

workdir="$PWD"
todo="$workdir/TODO.md"

usage() {
  cat >&2 <<'EOF'
usage: todo.sh list | add "<text>" | done "<text>" | remove "<text>" | top "<text>" | bottom "<text>"
       todo.sh --project <dir> <verb> "<text>"
EOF
  exit 2
}

# --- where -------------------------------------------------------------------
# The project the change is about. `--project` names another one, so that the
# Manager can work on a to-do file outside the directory it was started in.
if [ "${1:-}" = "--project" ] || [ "${1:-}" = "-C" ]; then
  [ "${2:-}" != "" ] || usage
  workdir="${2%/}"
  shift 2
fi

command="${1:-}"
[ -n "$command" ] || usage
shift

todo="$workdir/TODO.md"

# --- the header --------------------------------------------------------------
# The file says what its order means, so the rule travels with the file into a
# project that has never seen this plugin. Writing it normalises the header
# rather than only adding it, so a file that already carries the line does not
# collect a second one.
ensure_header() {
  local file="$1"
  if [ ! -f "$file" ]; then
    printf '# To-do\n\n%s\n\n' "$PRIORITY_LINE" > "$file"
    return 0
  fi
  awk -v line="$PRIORITY_LINE" '
    NR == 1 {
      if ($0 ~ /^# /) { print; print ""; print line; print ""; header = 1; next }
      print "# To-do"; print ""; print line; print ""; header = 1; print; header = 0; next
    }
    header && $0 == "" { next }
    header && index($0, line) > 0 { next }
    header { header = 0 }
    index($0, line) > 0 { next }
    { print }
  ' "$file" > "$file.tmp" && mv "$file.tmp" "$file"
}

# --- moving an item ----------------------------------------------------------
# `top` makes the item the first open one, `bottom` the last open one. The
# finished items stay where they are: only the order of the open ones is the
# priority.
move_item() {
  local file="$1" needle="$2" where="$3"
  awk -v needle="$needle" -v where="$where" -v priority="$PRIORITY_LINE" '
    { all[++m] = $0 }
    END {
      # The header block: the title, its blank, the priority line, its blank.
      header = 0
      if (m >= 1 && all[1] ~ /^# /) header = 1
      if (m >= 2 && all[2] == "") header = 2
      if (m >= 3 && index(all[3], priority) > 0) header = 3
      if (m >= 4 && all[4] == "") header = 4

      moved = 0
      for (i = 1; i <= m; i++) {
        if (!moved && index(all[i], "- [ ] " needle) > 0) { moved = all[i]; continue }
        lines[++n] = all[i]
      }
      if (!moved) { for (i = 1; i <= n; i++) print lines[i]; exit 0 }

      first_open = 0
      last_open = 0
      for (i = 1; i <= n; i++) {
        if (lines[i] ~ /^- \[ \] /) { if (first_open == 0) first_open = i; last_open = i }
      }

      if (where == "top") pos = (first_open > 0) ? first_open : header + 1
      else pos = (last_open > 0) ? last_open + 1 : header + 1

      for (i = 1; i <= n; i++) { if (i == pos) print moved; print lines[i] }
      if (pos > n) print moved
    }
  ' "$file" > "$file.tmp" && mv "$file.tmp" "$file"
}

case "$command" in
  list)
    [ -f "$todo" ] || { echo "no TODO.md in $workdir"; exit 0; }
    grep -nE '^[[:space:]]*[-*][[:space:]]+\[ \]' "$todo" || echo "(no open items)"
    ;;

  add)
    [ "${1:-}" = "" ] && usage
    ensure_header "$todo"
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
    ensure_header "$todo"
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
    ensure_header "$todo"
    awk -v needle="$1" '
      !removed && index($0, needle) > 0 { removed = 1; next }
      { print }
    ' "$todo" > "$todo.tmp" && mv "$todo.tmp" "$todo"
    echo "removed: $1"
    ;;

  top | bottom)
    [ "${1:-}" = "" ] && usage
    [ -f "$todo" ] || { echo "no TODO.md in $workdir"; exit 1; }
    if ! grep -qF -- "- [ ] $1" "$todo"; then
      echo "not found: $1" >&2
      exit 1
    fi
    ensure_header "$todo"
    move_item "$todo" "$1" "$command"
    echo "$command: $1"
    ;;

  *)
    usage
    ;;
esac
