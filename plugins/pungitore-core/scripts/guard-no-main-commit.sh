#!/usr/bin/env bash
# Hard Rule: never commit to main.
#
# PreToolUse hook on Bash. Denies a `git commit` when the branch it would land
# on is main or master. A command line that cannot be read is judged by what it
# plainly mentions (ADR-0026); any other internal failure allows the call
# through.
#
# The reading of the command line is in a helper, because it is a reading of
# shell: the words, which command each group of them is, and which repository
# a commit names. A pattern that matched "git" and "commit" anywhere in the
# line would deny a search for the word commit, and would miss the form that
# names a repository with `-C` — which is the form a session writes when it
# works in a directory other than the one it started in.
set -uo pipefail

HOOK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=hook-field.sh
. "$HOOK_DIR/hook-field.sh"
hook_input_init

# The toggle is read from the plugin's configuration, not from an argument.
toggle="$("$HOOK_DIR/toggle.sh" noCommitToMain 2>/dev/null || echo true)"
case "$toggle" in
  false | 0 | off | no) exit 0 ;;
esac

# Where the session is working, when the payload does not say.
working="${CLAUDE_PROJECT_DIR:-$PWD}"

# The commits in the command, and the directory each would land in.
commits="$("$PY" "$HOOK_DIR/_git_commits.py" --file "$HOOK_JSON_FILE" --cwd "$working" 2>/dev/null || true)"

reason=""
while IFS= read -r repo; do
  [ -n "$repo" ] || continue
  # `symbolic-ref` rather than `rev-parse`: a repository with no commits yet
  # still has a branch, and the first commit would land on it, while a
  # detached HEAD has none.
  branch="$(git -C "$repo" symbolic-ref --short HEAD 2>/dev/null || true)"
  case "$branch" in
    main | master)
      reason="A commit would land on '$branch' in $repo. Hard Rule: never commit to main. Create or switch to a feature branch and commit there."
      break
      ;;
  esac
done <<< "$commits"

[ -n "$reason" ] || exit 0

# The reason goes into JSON, so the quotes and backslashes in it are escaped.
escaped="$(printf '%s' "$reason" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g')"

cat <<EOF
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"$escaped"}}
EOF
exit 0
