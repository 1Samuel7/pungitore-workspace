#!/usr/bin/env bash
# install-global-rules.sh — write the workflow rules into ~/.claude/rules/.
#
#   install-global-rules.sh             install or refresh the rules
#   install-global-rules.sh --dry-run   say what would happen, change nothing
#   install-global-rules.sh --target DIR  write them somewhere else
#
# The bodies live in ../assets/rules/. They are the same text the skill
# writes, kept in one place so the two paths cannot drift apart: the skill
# and this script read the same files.
#
# A rule that admits no exception is a hook, not a rule file. These four are
# the ones that guide rather than deny: what the lifecycle is, what has to be
# verified, how a to-do is written, and when git may act on its own.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ASSETS="$HERE/../assets/rules"
TARGET="${HOME}/.claude/rules"
DRY_RUN=0

# The file each rule is written as. The name in ~/.claude/rules is what a
# person sees in the rules panel, so it carries the "pungitore-" prefix except
# for the git policy, which is the one a reader looks for by that name.
rule_name() {
  case "$1" in
    workflow.md) echo "pungitore-workflow.md" ;;
    verify.md) echo "pungitore-verify.md" ;;
    todo.md) echo "pungitore-todo.md" ;;
    git-workflow.md) echo "git-workflow.md" ;;
    *) echo "" ;;
  esac
}

while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY_RUN=1 ;;
    --target)
      shift
      TARGET="${1:-}"
      ;;
    -h|--help)
      sed -n '2,20p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "usage: install-global-rules.sh [--dry-run] [--target DIR]" >&2
      exit 2
      ;;
  esac
  shift
done

if [ ! -d "$ASSETS" ]; then
  echo "There are no rules at $ASSETS. Is this a full clone?" >&2
  exit 1
fi

if [ "$DRY_RUN" -eq 1 ]; then
  echo "Dry run. Nothing is written into $TARGET:"
  for asset in "$ASSETS"/*.md; do
    name="$(rule_name "$(basename "$asset")")"
    [ -n "$name" ] || continue
    echo "  $name"
  done
  exit 0
fi

mkdir -p "$TARGET"
written=0
for asset in "$ASSETS"/*.md; do
  [ -f "$asset" ] || continue
  name="$(rule_name "$(basename "$asset")")"
  if [ -z "$name" ]; then
    echo "There is no name for $(basename "$asset"); it was left out." >&2
    continue
  fi
  cp "$asset" "$TARGET/$name"
  echo "wrote: $TARGET/$name"
  written=$((written + 1))
done

if [ "$written" -eq 0 ]; then
  echo "No rule was written." >&2
  exit 1
fi

echo ""
echo "The rules of other people in $TARGET were left alone."
