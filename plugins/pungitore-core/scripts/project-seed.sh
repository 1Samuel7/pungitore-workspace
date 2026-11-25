#!/usr/bin/env bash
# project-seed.sh <projectPath>
#
# Prints the evidence a to-do file could be seeded from: the project's recent
# commit subjects and its open GitHub issues.
#
# It gathers; it does not decide. Nothing it prints becomes a to-do without
# the user's word, and it writes nothing at all.
set -uo pipefail

dir="${1:-}"
if [ -z "$dir" ]; then
  cat >&2 <<'EOF'
usage: project-seed.sh <projectPath>
EOF
  exit 2
fi

dir="${dir%/}"
if [ ! -d "$dir" ]; then
  echo "NOT_A_DIRECTORY: $dir"
  exit 1
fi

echo "PROJECT: $(basename "$dir")"
echo "PATH: $dir"

remote="$(git -C "$dir" remote get-url origin 2>/dev/null || true)"
echo "REMOTE: ${remote:-none}"

echo "COMMITS:"
if git -C "$dir" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  git -C "$dir" log -15 --format='COMMIT: %ad %s' --date=short 2>/dev/null || true
fi

echo "ISSUES:"
if [ -z "$remote" ]; then
  echo "GITHUB: no remote"
elif ! command -v gh >/dev/null 2>&1; then
  echo "GITHUB: gh is not installed"
else
  issues="$(cd "$dir" && gh issue list --limit 20 --state open --json number,title --jq '.[] | "ISSUE: #\(.number) \(.title)"' 2>/dev/null || true)"
  if [ -z "$issues" ]; then
    echo "GITHUB: none open, or the repository is not reachable"
  else
    printf '%s\n' "$issues"
  fi
fi
