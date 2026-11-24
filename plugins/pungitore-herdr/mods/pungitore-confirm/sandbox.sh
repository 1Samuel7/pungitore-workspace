#!/usr/bin/env bash
# sandbox.sh — the flags a session runs with when it is sandboxed.
#
# One implementation, two callers: the MCP server, which starts a session
# through `terminal.run`, and the dialog beside this script, which starts one
# through `tab.new`. Both ask this script, so the two paths cannot drift apart.
#
#   sandbox.sh <folder> <text> <settings-json>
#
# Prints the flags, one per line, and nothing else. Exits 3 when the folder is
# not in a git repository: there is no checkout to isolate the session in, and
# the caller runs the agent plainly. Exits 1 when something failed; the reason
# is on stderr.
#
# The settings layer is an argument rather than a file, so the script also
# runs on a machine that does not have this file: a space on another machine
# is started with the script's text, not with the script itself.
#
# The script takes no mode word, so it can be run either way:
#
#   bash sandbox.sh <folder> <text> <settings>
#   bash -c "$(cat sandbox.sh)" <anything> <folder> <text> <settings>
#
# In the second form the first word becomes $0 and the three arguments keep
# their places.
set -uo pipefail

folder="${1:-}"
text="${2:-}"
settings="${3:-}"

# The name of the checkout: the to-do in lowercase words, joined by dashes.
# Claude Code puts the branch at `worktree-<name>` and the checkout at
# `.claude/worktrees/<name>`.
slug() {
  printf '%s' "$1" |
    LC_ALL=C tr '[:upper:]' '[:lower:]' |
    LC_ALL=C sed -E 's/[^a-z0-9]+/-/g; s/^-+//; s/-+$//' |
    cut -c1-40 |
    LC_ALL=C sed -E 's/-+$//'
}

root="$(git -C "$folder" rev-parse --show-toplevel 2>/dev/null || true)"
if [ -z "$root" ]; then
  exit 3
fi

name="$(slug "$text")"
[ -n "$name" ] || name="session"

# The checkout lives inside the repository, at `.claude/worktrees/`. Git would
# otherwise offer that directory as an embedded repository, and `git add -A` in
# the parent would add it as a link. One line in .gitignore keeps the parent
# clean, and the line is only written when it is missing.
ignore="$root/.gitignore"
if ! git -C "$root" check-ignore -q ".claude/worktrees/$name" 2>/dev/null; then
  if [ -f "$ignore" ] && [ -s "$ignore" ] && [ -n "$(tail -c 1 "$ignore")" ]; then
    printf '\n' >>"$ignore" 2>/dev/null || true
  fi
  printf '# The checkouts Claude Code makes for a sandboxed session.\n.claude/worktrees/\n' \
    >>"$ignore" 2>/dev/null || true
fi

# The flags are Claude Code's own: `--worktree` makes the checkout and the
# branch and runs the session inside them, and `--settings` carries the
# sandbox that keeps the session's commands inside the checkout.
printf '%s\n' '--worktree' "$name" '--settings' "$settings"
