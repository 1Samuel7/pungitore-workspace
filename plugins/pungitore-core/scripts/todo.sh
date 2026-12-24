#!/usr/bin/env bash
# todo.sh — the to-do tool. The only sanctioned way to change TODO.md.
#
#   todo.sh list                  open items, in file order
#   todo.sh add "<text>"          append an open item
#   todo.sh done "<text>"         mark the matching item done
#   todo.sh remove "<text>"       delete the matching item
#   todo.sh top "<text>"          make the matching item the first open one
#   todo.sh bottom "<text>"       make the matching item the last open one
#   todo.sh edit "<old>" "<new>"  change the text of a to-do, following its links
#   todo.sh link "<a>" "<b>"      link two to-dos that need each other
#   todo.sh unlink "<a>" "<b>"    remove the link between two to-dos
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
       todo.sh edit "<old>" "<new>" | link "<a>" "<b>" | unlink "<a>" "<b>"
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

# --- the link syntax ---------------------------------------------------------
# A link is an indented arrow line directly under the to-do it belongs to:
#
#   - [ ] The spec
#     → The first ticket
#
# The link is undirected: the arrow records that the two to-dos need each
# other; linking either way is the same edge. The line carries no checkbox, so
# every reader that looks for to-do items ignores it.

# The awk helpers shared by the verbs that read or move links. is_item,
# item_text, is_link and link_target keep the reading of a line in one place.
AWK_HELPERS='
function is_item(line) { return line ~ /^[[:space:]]*[-*][[:space:]]+\[[ xX]\][[:space:]]+/ }
function item_text(line) {
  s = line
  sub(/^[[:space:]]*[-*][[:space:]]+\[[ xX]\][[:space:]]+/, "", s)
  sub(/[[:space:]]+$/, "", s)
  return s
}
function is_link(line) { return line ~ /^[[:space:]]+→[[:space:]]+/ }
function link_target(line) {
  s = line
  sub(/^[[:space:]]+→[[:space:]]+/, "", s)
  sub(/[[:space:]]+$/, "", s)
  return s
}
function link_line(target) { return "  → " target }
'

# --- moving an item ----------------------------------------------------------
# `top` makes the item the first open one, `bottom` the last open one. The
# finished items stay where they are: only the order of the open ones is the
# priority.
move_item() {
  local file="$1" needle="$2" where="$3"
  awk -v needle="$needle" -v where="$where" -v priority="$PRIORITY_LINE" \
    "$AWK_HELPERS"'
    { all[++m] = $0 }
    END {
      # The header block: the title, its blank, the priority line, its blank.
      header = 0
      if (m >= 1 && all[1] ~ /^# /) header = 1
      if (m >= 2 && all[2] == "") header = 2
      if (m >= 3 && index(all[3], priority) > 0) header = 3
      if (m >= 4 && all[4] == "") header = 4

      moved = 0
      count = 0
      for (i = 1; i <= m; i++) {
        if (!moved && index(all[i], "- [ ] " needle) > 0) {
          moved = 1
          count = 1
          block[count] = all[i]
          # The links of the item travel with it.
          j = i + 1
          while (j <= m && is_link(all[j])) {
            count++
            block[count] = all[j]
            j++
          }
          i = j - 1
          continue
        }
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

      for (i = 1; i <= n; i++) {
        if (i == pos) for (k = 1; k <= count; k++) print block[k]
        print lines[i]
      }
      if (pos > n) for (k = 1; k <= count; k++) print block[k]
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
    awk -v needle="$1" "$AWK_HELPERS"'
      { all[++m] = $0 }
      END {
        target = ""
        for (i = 1; i <= m; i++) {
          if (is_item(all[i]) && target == "" && index(all[i], needle) > 0) {
            target = item_text(all[i])
            drop[i] = 1
            # The links an item carries go with it.
            j = i + 1
            while (j <= m && is_link(all[j])) { drop[j] = 1; j++ }
          }
        }
        # Links from any other item that point at the removed one go too.
        if (target != "") {
          for (i = 1; i <= m; i++) {
            if (!drop[i] && is_link(all[i]) && link_target(all[i]) == target) drop[i] = 1
          }
        } else {
          for (i = 1; i <= m; i++) if (index(all[i], needle) > 0) { drop[i] = 1; break }
        }
        for (i = 1; i <= m; i++) if (!drop[i]) print all[i]
      }
    ' "$todo" > "$todo.tmp" && mv "$todo.tmp" "$todo"
    echo "removed: $1"
    ;;

  edit)
    [ "${1:-}" = "" ] || [ "${2:-}" = "" ] && usage
    [ -f "$todo" ] || { echo "no TODO.md in $workdir"; exit 1; }
    ensure_header "$todo"
    out="$(awk -v old="$1" -v neu="$2" "$AWK_HELPERS"'
      { all[++m] = $0 }
      END {
        found = 0
        exists = 0
        for (i = 1; i <= m; i++) {
          if (is_item(all[i])) {
            t = item_text(all[i])
            if (t == old) found = 1
            if (t == neu) exists = 1
          }
        }
        if (!found) exit 2
        if (exists && neu != old) exit 3
        for (i = 1; i <= m; i++) {
          line = all[i]
          if (is_item(line) && item_text(line) == old) {
            match(line, /^[[:space:]]*[-*][[:space:]]+\[[ xX]\][[:space:]]+/)
            line = substr(line, 1, RLENGTH) neu
          } else if (is_link(line) && link_target(line) == old) {
            match(line, /^[[:space:]]+→[[:space:]]+/)
            line = substr(line, 1, RLENGTH) neu
          }
          print line
        }
      }
    ' "$todo")"
    rc=$?
    if [ "$rc" -eq 2 ]; then
      echo "not found: $1" >&2
      exit 1
    fi
    if [ "$rc" -eq 3 ]; then
      echo "already exists: $2" >&2
      exit 1
    fi
    printf '%s\n' "$out" > "$todo.tmp" && mv "$todo.tmp" "$todo"
    echo "edited: $1 -> $2"
    ;;

  link)
    [ "${1:-}" = "" ] || [ "${2:-}" = "" ] && usage
    [ -f "$todo" ] || { echo "no TODO.md in $workdir"; exit 1; }
    if [ "$1" = "$2" ]; then
      echo "cannot link an item to itself" >&2
      exit 1
    fi
    ensure_header "$todo"
    out="$(awk -v a="$1" -v b="$2" "$AWK_HELPERS"'
      { all[++m] = $0 }
      END {
        idxA = 0
        foundB = 0
        cur = ""
        dup = 0
        for (i = 1; i <= m; i++) {
          if (is_item(all[i])) {
            cur = item_text(all[i])
            if (cur == a && idxA == 0) idxA = i
            if (cur == b) foundB = 1
          } else if (is_link(all[i])) {
            t = link_target(all[i])
            if ((cur == a && t == b) || (cur == b && t == a)) dup = 1
          } else {
            cur = ""
          }
        }
        if (idxA == 0 || !foundB) exit 2
        if (dup) exit 3
        j = idxA + 1
        while (j <= m && is_link(all[j])) j++
        for (i = 1; i <= m; i++) {
          print all[i]
          if (i == j - 1) print link_line(b)
        }
      }
    ' "$todo")"
    rc=$?
    if [ "$rc" -eq 2 ]; then
      echo "not found: both to-dos must exist" >&2
      exit 1
    fi
    if [ "$rc" -eq 3 ]; then
      echo "already linked: $1 — $2" >&2
      exit 0
    fi
    printf '%s\n' "$out" > "$todo.tmp" && mv "$todo.tmp" "$todo"
    echo "linked: $1 — $2"
    ;;

  unlink)
    [ "${1:-}" = "" ] || [ "${2:-}" = "" ] && usage
    [ -f "$todo" ] || { echo "no TODO.md in $workdir"; exit 1; }
    ensure_header "$todo"
    out="$(awk -v a="$1" -v b="$2" "$AWK_HELPERS"'
      { all[++m] = $0 }
      END {
        cur = ""
        removed = 0
        for (i = 1; i <= m; i++) {
          if (is_item(all[i])) {
            cur = item_text(all[i])
          } else if (is_link(all[i])) {
            t = link_target(all[i])
            if ((cur == a && t == b) || (cur == b && t == a)) { drop[i] = 1; removed++ }
          } else {
            cur = ""
          }
        }
        if (!removed) exit 2
        for (i = 1; i <= m; i++) if (!drop[i]) print all[i]
      }
    ' "$todo")"
    rc=$?
    if [ "$rc" -eq 2 ]; then
      echo "not linked: $1 — $2" >&2
      exit 1
    fi
    printf '%s\n' "$out" > "$todo.tmp" && mv "$todo.tmp" "$todo"
    echo "unlinked: $1 — $2"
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
