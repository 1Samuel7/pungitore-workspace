#!/usr/bin/env bash
# place.sh — where a repository lives on this machine, and where it will live
# if it is not here yet.
#
#   place.sh <name> [folder ...]
#   place.sh <owner>/<name> [folder ...]
#
# The folders are the ones the open spaces sit in: a repository that is already
# open somewhere is opened again, and not cloned a second time (ADR-0042).
#
# One line comes back:
#
#   folder<TAB><path>   the checkout: the one an open space sits in, the one
#                       this machine already had, or the clone it just made
#   taken<TAB><path>    the folder is there and it is not this repository
#   error<TAB><what>   missing-gh: there is no gh here; clone: it failed
#                       bad-request: the name is not a repository name
#
# The folder is not named after the repository — one machine holds
# `pungitore-workspace` in a folder called `PungitoreWorkspace` — so the
# checkout is found by its remote, and not by the name of its folder
# (ADR-0040).
#
# The projects root is ~/Downloads/PROJECTS, the root the plugin's own
# projects script reads.
#
# The dialog and the bridge both call this script, so the two cannot
# disagree about where a repository lands.
set -uo pipefail

repo="${1:-}"
shift || true
candidates=("$@")

case "$repo" in
  */*) owner="${repo%/*}"; name="${repo##*/}" ;;
  *)   owner=""; name="$repo" ;;
esac
name="${name%.git}"

# The name a repository may be given: the letters, the digits, the dot, the
# dash and the underscore. Nothing else — the name goes into a path and into
# a command of gh.
case "$name" in
  *[!A-Za-z0-9._-]*|"") printf 'error\tbad-request\n'; exit 0 ;;
esac
case "$owner" in
  "" ) ;;
  *[!A-Za-z0-9._-]*) printf 'error\tbad-request\n'; exit 0 ;;
esac

root="$HOME/Downloads/PROJECTS"
target="$root/$name"

lower() { printf '%s' "$1" | tr '[:upper:]' '[:lower:]'; }

wanted_name="$(lower "$name")"

# Whether a remote URL is the repository that is wanted. With an owner, both
# are compared; without one, only the name is.
matches() {
  u="${1:-}"
  [ -n "$u" ] || return 1
  u="${u%.git}"
  rest="${u%/*}"
  remote_owner="${rest##*/}"
  remote_owner="${remote_owner##*@}"
  remote_name="${u##*/}"
  [ "$(lower "$remote_name")" = "$wanted_name" ] || return 1
  [ -z "$owner" ] || [ "$(lower "$remote_owner")" = "$(lower "$owner")" ]
}

# The checkout this machine already has, in the projects root. It comes first:
# it is the one the repository belongs to.
for d in "$root"/*/; do
  [ -d "$d" ] || continue
  d="${d%/}"
  u=$(git -C "$d" remote get-url origin 2>/dev/null) || continue
  if matches "$u"; then
    printf 'folder\t%s\n' "$d"
    exit 0
  fi
done

# The checkout an open space sits in: the space is already about this
# repository, so it is opened again and nothing is cloned.
for c in ${candidates+"${candidates[@]}"}; do
  [ -n "$c" ] || continue
  u=$(git -C "$c" remote get-url origin 2>/dev/null) || continue
  if matches "$u"; then
    top=$(git -C "$c" rev-parse --show-toplevel 2>/dev/null) || top="$c"
    printf 'folder\t%s\n' "$top"
    exit 0
  fi
done

# Not here. The folder of that name is taken by something else, or the
# repository is cloned here.
if [ -e "$target" ]; then
  printf 'taken\t%s\n' "$target"
  exit 0
fi

if ! command -v gh >/dev/null 2>&1; then
  printf 'error\tmissing-gh\n'
  exit 0
fi

if ! gh repo clone "$repo" "$target" >/dev/null 2>&1; then
  printf 'error\tclone\n'
  exit 0
fi

printf 'folder\t%s\n' "$target"
