#!/usr/bin/env bash
# test-todo.sh — exercise the to-do tool.
#
# The tool is the only sanctioned writer of a to-do file, and a rule that
# blocks legitimate work is worse than no rule at all, so these cases cover
# both: what the tool writes, and where it refuses to.
#
#   bash plugins/pungitore-core/scripts/test-todo.sh
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TODO="$SCRIPT_DIR/todo.sh"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

pass=0
fail=0

ok()  { pass=$((pass + 1)); printf '  ok   %s\n' "$1"; }
bad() { fail=$((fail + 1)); printf '  FAIL %s\n' "$1"; [ -n "${2:-}" ] && printf '       %s\n' "$2"; }

PRIORITY="The first open item is the next one"

# open_items <file> — the open items, in the order the file keeps them.
open_items() {
  grep -E '^[[:space:]]*[-*][[:space:]]+\[ \]' "$1" 2>/dev/null \
    | sed -E 's/^[[:space:]]*[-*][[:space:]]+\[ \][[:space:]]*//'
}

# --- a file with a header ----------------------------------------------------
DIR="$WORK/one"
mkdir -p "$DIR"
cat > "$DIR/TODO.md" <<EOF
# To-do

$PRIORITY — the order of this file is its priority.

- [x] finished one
- [ ] alpha
- [ ] beta
EOF

out="$(cd "$DIR" && bash "$TODO" list)"
if printf '%s' "$out" | grep -q "alpha" && printf '%s' "$out" | grep -q "beta"; then
  ok "list shows the open items"
else
  bad "list shows the open items" "got: ${out:-<nothing>}"
fi
if printf '%s' "$out" | grep -q "finished one"; then
  bad "list hides the finished items" "got: $out"
else
  ok "list hides the finished items"
fi

# --- top and bottom ----------------------------------------------------------
(cd "$DIR" && bash "$TODO" top "beta" >/dev/null)
order="$(open_items "$DIR/TODO.md" | tr '\n' ',')"
if [ "$order" = "beta,alpha," ]; then
  ok "top makes an item the first open one"
else
  bad "top makes an item the first open one" "got: $order"
fi

(cd "$DIR" && bash "$TODO" bottom "beta" >/dev/null)
order="$(open_items "$DIR/TODO.md" | tr '\n' ',')"
if [ "$order" = "alpha,beta," ]; then
  ok "bottom makes an item the last open one"
else
  bad "bottom makes an item the last open one" "got: $order"
fi

if grep -q "finished one" "$DIR/TODO.md"; then
  ok "moving an item leaves the finished ones where they are"
else
  bad "moving an item leaves the finished ones where they are" "the finished item is gone"
fi

out="$(cd "$DIR" && bash "$TODO" top "nothing here" 2>&1)"
rc=$?
if [ "$rc" -ne 0 ] && printf '%s' "$out" | grep -q "not found"; then
  ok "top refuses an item that is not there"
else
  bad "top refuses an item that is not there" "got: $out (rc=$rc)"
fi

# --- the header --------------------------------------------------------------
DIR2="$WORK/two"
mkdir -p "$DIR2"
printf -- '- [ ] alpha\n' > "$DIR2/TODO.md"
(cd "$DIR2" && bash "$TODO" add "beta" >/dev/null)
if grep -qF "$PRIORITY" "$DIR2/TODO.md"; then
  ok "a file that had no header gets one"
else
  bad "a file that had no header gets one" "got: $(cat "$DIR2/TODO.md")"
fi
if [ "$(head -1 "$DIR2/TODO.md")" = "# To-do" ]; then
  ok "the header keeps the title first"
else
  bad "the header keeps the title first" "got: $(head -1 "$DIR2/TODO.md")"
fi

# --- the header is written once, however the file arrived ---------------------
DIR4="$WORK/four"
mkdir -p "$DIR4"
printf -- '# To-do\n\n\n%s — the order of this file is its priority.\n\n\n- [ ] alpha\n' "$PRIORITY" > "$DIR4/TODO.md"
(cd "$DIR4" && bash "$TODO" add "beta" >/dev/null)
count="$(grep -cF "$PRIORITY" "$DIR4/TODO.md")"
if [ "$count" = "1" ]; then
  ok "the priority line is written once"
else
  bad "the priority line is written once" "found $count"
fi
blanks="$(awk 'NR > 1 && /^$/ { n++; next } NR > 1 { exit } END { print n + 0 }' "$DIR4/TODO.md")"
if [ "$blanks" = "1" ]; then
  ok "one blank line follows the title"
else
  bad "one blank line follows the title" "got: $blanks blank lines"
fi
if sed -n 5p "$DIR4/TODO.md" | grep -q "^- \[ \] alpha$"; then
  ok "the items follow the header"
else
  bad "the items follow the header" "got: $(sed -n 5p "$DIR4/TODO.md")"
fi

# --- a new item lands at the bottom ------------------------------------------
order="$(open_items "$DIR2/TODO.md" | tr '\n' ',')"
if [ "$order" = "alpha,beta," ]; then
  ok "a new item is appended at the bottom"
else
  bad "a new item is appended at the bottom" "got: $order"
fi

# --- done and remove ---------------------------------------------------------
(cd "$DIR2" && bash "$TODO" done "alpha" >/dev/null)
if grep -q "^- \[x\] alpha$" "$DIR2/TODO.md"; then
  ok "done marks the item finished"
else
  bad "done marks the item finished" "got: $(cat "$DIR2/TODO.md")"
fi
(cd "$DIR2" && bash "$TODO" remove "beta" >/dev/null)
if grep -q "beta" "$DIR2/TODO.md"; then
  bad "remove deletes the item" "the item is still there"
else
  ok "remove deletes the item"
fi

# --- links -------------------------------------------------------------------
# Two to-dos that need each other carry an indented arrow line under one of
# them. The link is undirected, the line travels with its item, and edit and
# remove keep the text of the targets true.
DIR5="$WORK/five"
mkdir -p "$DIR5"
(cd "$DIR5" && bash "$TODO" add "Spec the map" >/dev/null)
(cd "$DIR5" && bash "$TODO" add "Ticket one" >/dev/null)
(cd "$DIR5" && bash "$TODO" add "Ticket two" >/dev/null)

(cd "$DIR5" && bash "$TODO" link "Spec the map" "Ticket one" >/dev/null)
if grep -qF -- "  → Ticket one" "$DIR5/TODO.md"; then
  ok "link writes the arrow line under its item"
else
  bad "link writes the arrow line under its item" "got: $(cat "$DIR5/TODO.md")"
fi
link_lines="$(grep -c '  → Ticket one' "$DIR5/TODO.md")"
(cd "$DIR5" && bash "$TODO" link "Spec the map" "Ticket one" >/dev/null 2>&1)
after_lines="$(grep -c '  → Ticket one' "$DIR5/TODO.md")"
if [ "$link_lines" = "1" ] && [ "$after_lines" = "1" ]; then
  ok "linking the same pair twice writes one line"
else
  bad "linking the same pair twice writes one line" "got $after_lines"
fi
# The reverse direction is the same undirected edge.
(cd "$DIR5" && bash "$TODO" link "Ticket one" "Spec the map" >/dev/null 2>&1)
after_rev="$(grep -c '→ Spec the map' "$DIR5/TODO.md")"
if [ "$after_rev" = "0" ]; then
  ok "the link is undirected: the reverse direction adds nothing"
else
  bad "the link is undirected: the reverse direction adds nothing" "got $after_rev"
fi

(cd "$DIR5" && bash "$TODO" link "Spec the map" "Ticket two" >/dev/null)
arrows="$(grep -c '  → ' "$DIR5/TODO.md")"
if [ "$arrows" = "2" ]; then
  ok "one item can link to more than one"
else
  bad "one item can link to more than one" "got $arrows arrows"
fi

(cd "$DIR5" && bash "$TODO" unlink "Spec the map" "Ticket two" >/dev/null)
if ! grep -qF -- "→ Ticket two" "$DIR5/TODO.md" && grep -qF -- "→ Ticket one" "$DIR5/TODO.md"; then
  ok "unlink removes only the named link"
else
  bad "unlink removes only the named link" "got: $(cat "$DIR5/TODO.md")"
fi
(cd "$DIR5" && bash "$TODO" unlink "Ticket one" "Spec the map" >/dev/null)
if ! grep -qF -- "→ " "$DIR5/TODO.md"; then
  ok "unlink finds the link from either end"
else
  bad "unlink finds the link from either end" "got: $(cat "$DIR5/TODO.md")"
fi

out="$(cd "$DIR5" && bash "$TODO" link "Spec the map" "nope" 2>&1)"
rc=$?
if [ "$rc" -ne 0 ]; then
  ok "link refuses a to-do that is not there"
else
  bad "link refuses a to-do that is not there" "got: $out"
fi
out="$(cd "$DIR5" && bash "$TODO" link "Spec the map" "Spec the map" 2>&1)"
rc=$?
if [ "$rc" -ne 0 ]; then
  ok "link refuses an item linked to itself"
else
  bad "link refuses an item linked to itself" "got: $out"
fi

# edit changes the text and every arrow that names it.
(cd "$DIR5" && bash "$TODO" link "Spec the map" "Ticket one" >/dev/null)
(cd "$DIR5" && bash "$TODO" edit "Ticket one" "Ticket 1" >/dev/null)
if grep -qF -- "- [ ] Ticket 1" "$DIR5/TODO.md" && grep -qF -- "  → Ticket 1" "$DIR5/TODO.md"; then
  ok "edit rewrites the item and the links that name it"
else
  bad "edit rewrites the item and the links that name it" "got: $(cat "$DIR5/TODO.md")"
fi

# top and bottom move the item together with its links.
(cd "$DIR5" && bash "$TODO" bottom "Spec the map" >/dev/null)
last_block="$(tail -3 "$DIR5/TODO.md" | tr '\n' '|')"
if printf '%s' "$last_block" | grep -qF -- "- [ ] Spec the map|  → Ticket 1|"; then
  ok "moving an item carries its links with it"
else
  bad "moving an item carries its links with it" "got: $last_block"
fi

# remove takes the item's own links and the links that point at it.
(cd "$DIR5" && bash "$TODO" remove "Ticket 1" >/dev/null)
if ! grep -qF -- "Ticket 1" "$DIR5/TODO.md"; then
  ok "remove takes the links that point at the removed item"
else
  bad "remove takes the links that point at the removed item" "got: $(cat "$DIR5/TODO.md")"
fi
(cd "$DIR5" && bash "$TODO" link "Spec the map" "Ticket two" >/dev/null 2>&1)
# Ticket two is still there; link Spec -> Ticket two, then remove Spec.
(cd "$DIR5" && bash "$TODO" remove "Spec the map" >/dev/null)
if ! grep -qF -- "→ " "$DIR5/TODO.md"; then
  ok "remove takes the links the item carries"
else
  bad "remove takes the links the item carries" "got: $(cat "$DIR5/TODO.md")"
fi

# --- another project ---------------------------------------------------------
DIR3="$WORK/three"
mkdir -p "$DIR3"
(cd "$WORK" && bash "$TODO" --project "$DIR3" add "across" >/dev/null)
if [ -f "$DIR3/TODO.md" ] && grep -q "across" "$DIR3/TODO.md"; then
  ok "--project writes in the project it names"
else
  bad "--project writes in the project it names" "got: $(ls "$DIR3" 2>/dev/null)"
fi
if [ -f "$WORK/TODO.md" ]; then
  bad "--project does not write where it was run" "a TODO.md appeared in $WORK"
else
  ok "--project does not write where it was run"
fi

out="$(cd "$WORK" && bash "$TODO" --project "$DIR3" list)"
if printf '%s' "$out" | grep -q "across"; then
  ok "--project lists the project it names"
else
  bad "--project lists the project it names" "got: ${out:-<nothing>}"
fi

echo
echo "passed: $pass   failed: $fail"
[ "$fail" -eq 0 ]
