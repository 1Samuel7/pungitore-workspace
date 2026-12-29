#!/usr/bin/env bash
# place.sh — where a repository lives on this machine, and where it will live
# if it is not here yet.
#
#   place.sh <name> [folder ...]         find it, and clone it when it is missing
#   place.sh --find <name> [folder ...]  only look for it
#   place.sh --clone <name>              clone it into the projects root
#   place.sh --where <name>              where it will land, and how big it is
#
# The name is a repository name, or `owner/name`.
#
# The folders are the ones the open spaces sit in: a repository that is already
# open somewhere is opened again, and not cloned a second time (ADR-0042).
#
# One line comes back:
#
#   folder<TAB><path>   the checkout: the one an open space sits in, the one
#                       this machine already had, or the clone it just made
#   taken<TAB><path>    the folder is there and it is not this repository
#   missing             it is not here and it has to be cloned (`--find` only)
#   where<TAB><path><TAB><bytes>
#                       where the repository will land, and the size of it on
#                       GitHub, for the bar that follows the clone (ADR-0061).
#                       `--where` only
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
# The clone is made over HTTPS with the credential `gh` already holds, and
# never asks a question: a machine whose SSH key needs a passphrase would sit
# there waiting for an answer that is never coming. The clone either happens
# or it fails, and it fails at once.
#
# The dialog and the bridge both call this script, so the two cannot
# disagree about where a repository lands.
set -uo pipefail

mode="all"
case "${1:-}" in
  --find)  mode="find";  shift ;;
  --clone) mode="clone"; shift ;;
  --where) mode="where"; shift ;;
esac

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

# `--where` asks only this: where the repository will land, and how big it is
# on GitHub. The bar that follows the clone needs both (ADR-0061), and the
# clone itself is made by the caller, so that it can be watched while it
# happens.
if [ "$mode" = "where" ]; then
  kb=""
  if command -v gh >/dev/null 2>&1; then
    kb="$(gh repo view "$repo" --json diskUsage -q .diskUsage 2>/dev/null)" || kb=""
  fi
  case "$kb" in
    ''|*[!0-9]*) kb=0 ;;
  esac
  printf 'where\t%s\t%s\n' "$target" "$((kb * 1024))"
  exit 0
fi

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

# `--clone` never looks: it clones, or it says why it could not.
if [ "$mode" = "clone" ]; then
  :
# `--find` never clones: it says the repository is not here.
elif [ "$mode" = "find" ]; then
  if [ -e "$target" ]; then
    printf 'taken\t%s\n' "$target"
  else
    printf 'missing\n'
  fi
  exit 0
fi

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

# The clone never asks a question: no passphrase, no host key, no login.
export GIT_TERMINAL_PROMPT=0
export GIT_SSH_COMMAND="${GIT_SSH_COMMAND:-ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new}"
export GH_PROMPT_DISABLED=1

# The address to clone from: the owner is known, so it is said; without one,
# gh is asked, because only gh knows which account a bare name belongs to.
url=""
if [ -n "$owner" ]; then
  url="https://github.com/$owner/$name"
elif command -v gh >/dev/null 2>&1; then
  url=$(gh repo view "$name" --json url -q .url 2>/dev/null) || url=""
fi

if [ -n "$url" ]; then
  # The credential is gh's own: the machine needs no SSH key of its own.
  git -c credential.helper='!gh auth git-credential' clone --quiet "$url" "$target" >/dev/null 2>&1 \
    || { printf 'error\tclone\n'; exit 0; }
else
  gh repo clone "$repo" "$target" >/dev/null 2>&1 || { printf 'error\tclone\n'; exit 0; }
fi

printf 'folder\t%s\n' "$target"
