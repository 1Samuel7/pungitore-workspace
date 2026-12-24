#!/usr/bin/env bash
# projects.sh — the facts about every project under the projects root.
#
# Prints one block per project, most recent first, and nothing else. It does
# not interpret: deciding what to work on is the Manager's job.
#
# The root is the plugin's `projectsRoot` option and defaults to
# ~/Downloads/PROJECTS. A project is a folder one level below the root that
# is a git repository or holds a to-do file. A repository with no to-do file
# is an untracked project: its outstanding work is held nowhere.
#
# A project's activity is the newer of its last commit and the last change to
# its to-do file. Recency decides what to work on (ADR-0033).
#
# The shape is fixed, so the overnight scheduler can read the same list the
# Manager reads.
set -uo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

root="$("$script_dir/read-option.sh" projectsRoot 2>/dev/null || true)"
[ -n "$root" ] || root="$HOME/Downloads/PROJECTS"
root="${root%/}"

echo "ROOT: $root"

if [ ! -d "$root" ]; then
  echo "ROOT_MISSING: yes"
  echo "PROJECTS: total=0 tracked=0 untracked=0"
  exit 0
fi

# The to-do file, wherever the project keeps it — the same places the
# workflow-state script looks for it.
todo_of() {
  local dir="$1" candidate
  for candidate in TODO.md todo.md docs/TODO.md .todo/TODO.md; do
    if [ -f "$dir/$candidate" ]; then
      printf '%s\n' "$dir/$candidate"
      return 0
    fi
  done
  return 1
}

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

index="$tmp/index"
: > "$index"

total=0
tracked=0
untracked=0

for dir in "$root"/*/; do
  [ -d "$dir" ] || continue
  dir="${dir%/}"
  name="$(basename "$dir")"

  # The folder is a repository when it is the root of one — not when it is a
  # directory inside somebody else's repository.
  git_repo=no
  top="$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null || true)"
  if [ -n "$top" ] && [ "$(cd "$top" 2>/dev/null && pwd -P)" = "$(cd "$dir" && pwd -P)" ]; then
    git_repo=yes
  fi

  todo="$(todo_of "$dir" || true)"
  commit_date=""
  if [ "$git_repo" = yes ]; then
    commit_date="$(git -C "$dir" log -1 --format=%ad --date=short 2>/dev/null || true)"
  fi

  # A project is a repository or a folder that holds a to-do file. Anything
  # else under the root is not a project, and is left out.
  if [ "$git_repo" != yes ] && [ -z "$todo" ]; then
    continue
  fi

  if [ -n "$todo" ]; then
    tracked=$((tracked + 1))
    todo_date="$(date -r "$todo" +%F 2>/dev/null || echo "")"
  else
    untracked=$((untracked + 1))
    todo_date=""
  fi

  # The activity is the newer of the two dates that say the work happened:
  # the last commit and the last change to the to-do file. A folder's own
  # timestamp is not one of them — it moves whenever a file appears in it.
  activity=""
  for candidate_date in "$commit_date" "$todo_date"; do
    [ -n "$candidate_date" ] || continue
    if [ -z "$activity" ] || [ "$candidate_date" \> "$activity" ]; then
      activity="$candidate_date"
    fi
  done

  open=0
  finished=0
  items=""
  links=""
  if [ -n "$todo" ]; then
    open="$(grep -cE '^[[:space:]]*[-*][[:space:]]+\[ \]' "$todo" 2>/dev/null || true)"
    finished="$(grep -cE '^[[:space:]]*[-*][[:space:]]+\[xX]' "$todo" 2>/dev/null || true)"
    items="$(grep -E '^[[:space:]]*[-*][[:space:]]+\[ \]' "$todo" 2>/dev/null \
      | head -3 \
      | sed -E 's/^[[:space:]]*[-*][[:space:]]+\[ \][[:space:]]*//' || true)"
    # The links between open to-dos: an indented arrow line under the item it
    # belongs to (the to-do tool writes them; ADR-0051). Undirected: the same
    # edge is reported once, whichever side carries the arrow.
    links="$(awk '
      function item_text(line) {
        s = line
        sub(/^[[:space:]]*[-*][[:space:]]+\[[ xX]\][[:space:]]+/, "", s)
        sub(/[[:space:]]+$/, "", s)
        return s
      }
      {
        if ($0 ~ /^[[:space:]]*[-*][[:space:]]+\[ \][[:space:]]+/) {
          cur = item_text($0)
          open[cur] = 1
          next
        }
        if ($0 ~ /^[[:space:]]*[-*][[:space:]]+\[[xX]\][[:space:]]+/) { cur = ""; next }
        if ($0 ~ /^[[:space:]]+→[[:space:]]+/ && cur != "") {
          target = $0
          sub(/^[[:space:]]+→[[:space:]]+/, "", target)
          sub(/[[:space:]]+$/, "", target)
          from[++k] = cur
          to[k] = target
          next
        }
        if ($0 !~ /^[[:space:]]*$/) cur = ""
      }
      END {
        for (i = 1; i <= k; i++) {
          a = from[i]; b = to[i]
          if (!(a in open) || !(b in open) || a == b) continue
          if ((a SUBSEP b) in seen) continue
          seen[a SUBSEP b] = 1
          seen[b SUBSEP a] = 1
          print a " => " b
        }
      }
    ' "$todo" 2>/dev/null || true)"
  fi
  open="${open:-0}"
  finished="${finished:-0}"

  {
    echo "PROJECT: $name"
    echo "PATH: $dir"
    echo "GIT: $git_repo"
    echo "TODO_FILE: $([ -n "$todo" ] && echo yes || echo no)"
    echo "ACTIVITY: $activity"
    echo "OPEN: $open"
    echo "DONE: $finished"
    while IFS= read -r item; do
      [ -n "$item" ] && echo "TODO: $item"
    done <<< "$items"
    while IFS= read -r link; do
      [ -n "$link" ] && echo "LINK: $link"
    done <<< "$links"
  } > "$tmp/block.$total"

  printf '%s\t%s\t%s\n' "$activity" "$name" "$total" >> "$index"
  total=$((total + 1))
done

sort -t"$(printf '\t')" -k1,1r -k2,2 "$index" | while IFS="$(printf '\t')" read -r activity name block; do
  cat "$tmp/block.$block"
  echo "---"
done

echo "PROJECTS: total=$total tracked=$tracked untracked=$untracked"
