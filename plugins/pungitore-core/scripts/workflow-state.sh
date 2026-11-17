#!/usr/bin/env bash
# workflow-state.sh — the factual basis for the Workflow State.
#
# Prints what is true about the working tree and nothing else. It does not
# interpret: deciding which lifecycle stage this is, and naming the next
# action, is the job of the orientation skill.
#
# Output is meant to be read by a model, so it is short and flat.
set -uo pipefail

workdir="$PWD"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$workdir" 2>/dev/null || { echo "PROJECT: (no directory)"; exit 0; }

root="$(git rev-parse --show-toplevel 2>/dev/null || echo "$workdir")"
cd "$root" 2>/dev/null || true

echo "PROJECT: $root"
echo "PATH: $workdir"

# --- git -------------------------------------------------------------------
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  branch="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo unknown)"
  dirty="$(git status --porcelain 2>/dev/null | grep -c . || true)"
  echo "GIT: branch=$branch uncommitted=${dirty:-0}"
  last="$(git log -1 --format='%h %s' 2>/dev/null || true)"
  [ -n "$last" ] && echo "GIT_LAST: $last"
  upstream="$(git rev-parse --abbrev-ref '@{u}' 2>/dev/null || true)"
  if [ -n "$upstream" ]; then
    counts="$(git rev-list --left-right --count "@{u}...HEAD" 2>/dev/null || true)"
    echo "GIT_UPSTREAM: $upstream behind/ahead=$counts"
  fi
  recent="$(git log --oneline -5 2>/dev/null | tr '\n' ';' || true)"
  [ -n "$recent" ] && echo "GIT_RECENT: $recent"
else
  echo "GIT: not a repository"
fi

# --- to-do -----------------------------------------------------------------
todo=""
for candidate in TODO.md todo.md docs/TODO.md .todo/TODO.md; do
  [ -f "$candidate" ] && todo="$candidate" && break
done
if [ -n "$todo" ]; then
  open_count="$(grep -cE '^[[:space:]]*[-*][[:space:]]+\[ \]' "$todo" 2>/dev/null || true)"
  done_count="$(grep -cE '^[[:space:]]*[-*][[:space:]]+\[xX]' "$todo" 2>/dev/null || true)"
  echo "TODO: $todo open=${open_count:-0} done=${done_count:-0}"
  grep -E '^[[:space:]]*[-*][[:space:]]+\[ \]' "$todo" 2>/dev/null | head -10 | sed 's/^/TODO_ITEM: /'
else
  echo "TODO: none"
fi

# --- lifecycle artefacts ---------------------------------------------------
adr_n="$(find docs/adr -maxdepth 1 -name '*.md' 2>/dev/null | wc -l)"
[ "${adr_n:-0}" -gt 0 ] && echo "ADR_COUNT: $adr_n"

spec_files="$(find . -maxdepth 2 -path ./.git -prune -o \( -iname 'spec*.md' -o -iname '*spec.md' \) -print 2>/dev/null | head -10)"
[ -n "$spec_files" ] && echo "SPEC: $(echo "$spec_files" | tr '\n' ' ')"

plan_files="$(find . -maxdepth 2 -path ./.git -prune -o \( -iname 'plan*.md' -o -iname 'roadmap*.md' \) -print 2>/dev/null | head -10)"
[ -n "$plan_files" ] && echo "PLAN: $(echo "$plan_files" | tr '\n' ' ')"

ticket_files="$(find . -maxdepth 3 -path ./.git -prune -o -path '*ticket*' -name '*.md' -print 2>/dev/null | head -10)"
[ -n "$ticket_files" ] && echo "TICKETS: $(echo "$ticket_files" | tr '\n' ' ')"

test_n="$(find . -maxdepth 4 -path ./.git -prune -o \( -iname '*test*' -o -iname '*spec*' \) \( -name '*.py' -o -name '*.js' -o -name '*.ts' -o -name '*.rb' -o -name '*.go' -o -name '*.rs' \) -print 2>/dev/null | wc -l)"
[ "${test_n:-0}" -gt 0 ] && echo "TEST_FILES: $test_n"

# --- rules the Learning Loop has promoted ---------------------------------
global_rules="$(find "$HOME/.claude/rules" -maxdepth 1 -name '*.md' 2>/dev/null | wc -l)"
[ "${global_rules:-0}" -gt 0 ] && echo "GLOBAL_RULES: $global_rules"
project_rules="$(find .claude/rules -maxdepth 1 -name '*.md' 2>/dev/null | wc -l)"
[ "${project_rules:-0}" -gt 0 ] && echo "PROJECT_RULES: $project_rules"

# --- candidate lessons waiting to be promoted ------------------------------
# The Learning Loop publishes how many candidates are waiting in a marker
# comment inside its data directory, so this script reads a fact rather than
# parsing another plugin's files: the marker is the contract, the directory it
# lives in is an accident of layout (ADR-0013).
data_root="$HOME/.claude/plugins/data"
staged_pending=0
if [ -d "$data_root" ]; then
  staged_pending="$(grep -rhoE '<!-- pungitore-learning: pending [0-9]+ -->' "$data_root" 2>/dev/null \
    | sed -E 's/.*pending ([0-9]+) -->.*/\1/' \
    | awk '{ total += $1 } END { print total + 0 }')"
fi
echo "STAGED: pending=${staged_pending:-0}"

# --- verify ----------------------------------------------------------------
verify_out="$("$SCRIPT_DIR/verify.sh" --print 2>/dev/null || true)"
[ -n "$verify_out" ] && echo "VERIFY: $(echo "$verify_out" | tr '\n' ' ' | sed 's/  */ /g')"

# --- github ----------------------------------------------------------------
if command -v gh >/dev/null 2>&1 && git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  issues="$(timeout 10 gh issue list --limit 20 --json number,title,state 2>/dev/null || true)"
  if [ -n "$issues" ]; then
    if command -v jq >/dev/null 2>&1; then
      open_n="$(printf '%s' "$issues" | jq '[.[] | select(.state=="OPEN")] | length' 2>/dev/null || echo "?")"
      echo "ISSUES: open=$open_n"
      printf '%s' "$issues" | jq -r '.[] | "ISSUE: #\(.number) [\(.state)] \(.title)"' 2>/dev/null | head -10
    fi
  fi
fi
