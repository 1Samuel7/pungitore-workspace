#!/usr/bin/env bash
# test-projects.sh — exercise the fact scripts the Manager reads.
#
# The Manager decides nothing on its own: it reads what these scripts print.
# A wrong fact is a wrong answer, so the cases below fix the dates and check
# that the ranking, the tracked projects and the untracked ones come out as
# the design says.
#
#   bash plugins/pungitore-core/scripts/test-projects.sh
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECTS="$SCRIPT_DIR/projects.sh"
SEED="$SCRIPT_DIR/project-seed.sh"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

pass=0
fail=0

ok()  { pass=$((pass + 1)); printf '  ok   %s\n' "$1"; }
bad() { fail=$((fail + 1)); printf '  FAIL %s\n' "$1"; [ -n "${2:-}" ] && printf '       %s\n' "$2"; }

ROOT="$WORK/root"
mkdir -p "$ROOT"

commit_on() {
  local dir="$1" date="$2" message="$3"
  git -C "$dir" init -q 2>/dev/null
  GIT_AUTHOR_DATE="$date" GIT_COMMITTER_DATE="$date" \
    git -C "$dir" -c user.name=test -c user.email=test@example.com \
    commit -q --allow-empty -m "$message" 2>/dev/null
}

# --- projA: a repository with a to-do file -----------------------------------
A="$ROOT/projA"
mkdir -p "$A"
commit_on "$A" "2026-01-01T10:00:00" "the first commit"
printf -- '- [ ] alpha\n  → beta\n  → ghost\n- [ ] beta\n' > "$A/TODO.md"
touch -d "2026-03-01 10:00:00" "$A/TODO.md"

# --- projB: a repository with no to-do file -----------------------------------
B="$ROOT/projB"
mkdir -p "$B"
commit_on "$B" "2026-06-01T10:00:00" "the only commit"

# --- projC: no repository, but a to-do file ----------------------------------
C="$ROOT/projC"
mkdir -p "$C"
printf -- '- [ ] gamma\n' > "$C/TODO.md"
touch -d "2026-05-01 10:00:00" "$C/TODO.md"

# --- projD: neither a repository nor a to-do file -----------------------------
mkdir -p "$ROOT/projD"

# --- a repository two levels down ---------------------------------------------
mkdir -p "$ROOT/projE/nested"
commit_on "$ROOT/projE/nested" "2026-07-01T10:00:00" "nested commit"

OUT="$(CLAUDE_PLUGIN_OPTION_PROJECTSROOT="$ROOT" bash "$PROJECTS" 2>&1)"

# field <project> <key> — one line of that project's block.
field() {
  printf '%s' "$OUT" | awk -v project="$1" -v key="$2" '
    $0 == "PROJECT: " project { inside = 1; next }
    inside && /^---$/ { inside = 0 }
    inside && index($0, key ": ") == 1 { print substr($0, length(key) + 3); exit }
  '
}

order="$(printf '%s' "$OUT" | grep '^PROJECT: ' | sed -E 's/^PROJECT: //' | tr '\n' ',')"
if [ "$order" = "projB,projC,projA," ]; then
  ok "the projects are ranked by how recently they were touched"
else
  bad "the projects are ranked by how recently they were touched" "got: $order"
fi

if [ "$(field projA TODO_FILE)" = "yes" ]; then
  ok "a project with a to-do file is tracked"
else
  bad "a project with a to-do file is tracked" "got: $(field projA TODO_FILE)"
fi

if [ "$(field projB TODO_FILE)" = "no" ]; then
  ok "a project without a to-do file is untracked"
else
  bad "a project without a to-do file is untracked" "got: $(field projB TODO_FILE)"
fi

if [ "$(field projC GIT)" = "no" ]; then
  ok "a folder with a to-do file counts even without a repository"
else
  bad "a folder with a to-do file counts even without a repository" "got: $(field projC GIT)"
fi

if [ "$(field projA ACTIVITY)" = "2026-03-01" ]; then
  ok "the activity is the newer of the commit and the to-do file"
else
  bad "the activity is the newer of the commit and the to-do file" "got: $(field projA ACTIVITY)"
fi

if [ "$(field projB ACTIVITY)" = "2026-06-01" ]; then
  ok "a project with no to-do file is dated by its last commit"
else
  bad "a project with no to-do file is dated by its last commit" "got: $(field projB ACTIVITY)"
fi

if [ "$(field projC ACTIVITY)" = "2026-05-01" ]; then
  ok "a project with no repository is dated by its to-do file"
else
  bad "a project with no repository is dated by its to-do file" "got: $(field projC ACTIVITY)"
fi

if [ "$(field projA OPEN)" = "2" ]; then
  ok "the open items are counted"
else
  bad "the open items are counted" "got: $(field projA OPEN)"
fi

if [ "$(field projA TODO)" = "alpha" ]; then
  ok "the open items are printed in the order the file keeps them"
else
  bad "the open items are printed in the order the file keeps them" "got: $(field projA TODO)"
fi

if [ "$(field projA LINK)" = "alpha => beta" ]; then
  ok "the links between open items are printed"
else
  bad "the links between open items are printed" "got: $(field projA LINK)"
fi

link_count="$(printf '%s' "$OUT" | awk '$0 == "PROJECT: projA" { inside = 1; next } inside && /^---$/ { inside = 0 } inside && index($0, "LINK: ") == 1 { n++ } END { print n + 0 }')"
if [ "$link_count" = "1" ]; then
  ok "a link to an item that is not there is left out, and an edge is printed once"
else
  bad "a link to an item that is not there is left out, and an edge is printed once" "got $link_count links"
fi

if printf '%s' "$OUT" | grep -q '^PROJECTS: total=3 tracked=2 untracked=1$'; then
  ok "the counts say what is tracked and what is not"
else
  bad "the counts say what is tracked and what is not" "got: $(printf '%s' "$OUT" | grep '^PROJECTS: ')"
fi

if printf '%s' "$OUT" | grep -q 'projD'; then
  bad "a folder that is neither a repository nor a project is left out" "projD was listed"
else
  ok "a folder that is neither a repository nor a project is left out"
fi

if printf '%s' "$OUT" | grep -q 'nested'; then
  bad "the scan goes one level down" "the nested repository was listed"
else
  ok "the scan goes one level down"
fi

# --- a root that is not there --------------------------------------------------
OUT="$(CLAUDE_PLUGIN_OPTION_PROJECTSROOT="$WORK/nowhere" bash "$PROJECTS" 2>&1)"
if printf '%s' "$OUT" | grep -q '^ROOT_MISSING: yes$'; then
  ok "a root that is not there says so"
else
  bad "a root that is not there says so" "got: $OUT"
fi

# --- the seed ------------------------------------------------------------------
OUT="$(bash "$SEED" "$A" 2>&1)"
if printf '%s' "$OUT" | grep -q '^PROJECT: projA$' && printf '%s' "$OUT" | grep -q '^COMMIT: '; then
  ok "the seed gathers the commit subjects"
else
  bad "the seed gathers the commit subjects" "got: $OUT"
fi

OUT="$(bash "$SEED" "$B" 2>&1)"
if printf '%s' "$OUT" | grep -q '^REMOTE: none$'; then
  ok "the seed says when there is no remote"
else
  bad "the seed says when there is not remote" "got: $OUT"
fi

OUT="$(bash "$SEED" "$WORK/nowhere" 2>&1)"
rc=$?
if [ "$rc" -ne 0 ]; then
  ok "the seed refuses a path that is not there"
else
  bad "the seed refuses a path that is not there" "got: $OUT"
fi

echo
echo "passed: $pass   failed: $fail"
[ "$fail" -eq 0 ]
