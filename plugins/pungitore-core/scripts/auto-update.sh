#!/usr/bin/env bash
# auto-update.sh — keeps the installed workflow in step with the repository.
#
#   auto-update.sh             check, and update if there is something new
#   auto-update.sh --force     check now, ignoring the time between checks
#   auto-update.sh --status    say what is installed and what is available
#
# It runs from a SessionStart hook. Two rules shape it:
#
#   1. It never breaks the session. Every failure ends in silence: a machine
#      without network, a repository that moved, a plugin that refuses to
#      update — none of that is the session's business.
#   2. It says something only when it did something. A hook that prints on
#      every session is noise, and noise is what people learn to ignore.
#
# The check is throttled: the repository is asked at most every few hours, so
# opening twenty sessions does not mean twenty fetches.
set -uo pipefail

CONFIG_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
MARKETPLACE="pungitore-workspace"
STATE_DIR="$CONFIG_DIR/pungitore"
CHECK_FILE="$STATE_DIR/last-check"
LOG_FILE="$STATE_DIR/auto-update.log"
THROTTLE_HOURS="${PUNGITORE_UPDATE_HOURS:-6}"
PREFIX="pungitore-"

FORCE=0
STATUS=0

while [ $# -gt 0 ]; do
  case "$1" in
    --force) FORCE=1 ;;
    --status) STATUS=1 ;;
    -h|--help)
      sed -n '2,22p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *) exit 2 ;;
  esac
  shift
done

say() { printf '%s\n' "$*"; }
note() {
  mkdir -p "$STATE_DIR" 2>/dev/null || return 0
  printf '%s %s\n' "$(date -Is)" "$*" >>"$LOG_FILE" 2>/dev/null || true
}
fail() {
  note "failed: $*"
  exit 0
}

command -v claude >/dev/null 2>&1 || exit 0
command -v git >/dev/null 2>&1 || exit 0
command -v python3 >/dev/null 2>&1 || exit 0

# ---------------------------------------------------------------- the checkout

checkout() {
  # The name of the folder is Claude Code's business, not ours: it has been
  # both "pungitore-workspace" and "1Samuel7-pungitore-workspace". So ask
  # where the marketplace lives, and fall back to the obvious name.
  local found
  found="$(claude plugin marketplace list --json 2>/dev/null | python3 -c '
import json, sys
try:
    data = json.load(sys.stdin)
except Exception:
    sys.exit(0)
rows = data if isinstance(data, list) else data.get("marketplaces", [])
for row in rows:
    name = row.get("name") or row.get("id") or ""
    if name.split("@")[0] != sys.argv[1]:
        continue
    path = (row.get("installLocation") or row.get("installPath")
            or row.get("path") or row.get("location") or "")
    if path:
        print(path)
' "$MARKETPLACE" 2>/dev/null | head -1)"
  if [ -n "$found" ] && [ -d "$found/.git" ]; then
    printf '%s\n' "$found"
    return 0
  fi
  local guess="$CONFIG_DIR/plugins/marketplaces/$MARKETPLACE"
  if [ -d "$guess/.git" ]; then
    printf '%s\n' "$guess"
    return 0
  fi
  return 1
}

DIR="$(checkout)" || exit 0

# ------------------------------------------------------------------ the check

last_check_age_hours() {
  [ -f "$CHECK_FILE" ] || { echo 999; return 0; }
  local then now
  then="$(cat "$CHECK_FILE" 2>/dev/null || echo 0)"
  now="$(date +%s)"
  echo $(( (now - then) / 3600 ))
}

touch_check() {
  mkdir -p "$STATE_DIR" 2>/dev/null || return 0
  date +%s >"$CHECK_FILE" 2>/dev/null || true
}

# The versions the repository offers, read from the remote branch rather than
# from the checkout: the checkout is one `git pull` behind, and the whole
# point of this script is to find out what has not arrived yet.
#
# The version that counts is the one in each plugin's own manifest, not the
# one the marketplace entry carries: it is the plugin's manifest that decides
# what gets installed. The marketplace entry is only the list of names.
available_versions() {
  git -C "$DIR" fetch --quiet --no-tags origin 2>/dev/null || return 1
  local ref="origin/main"
  git -C "$DIR" rev-parse --verify --quiet "$ref" >/dev/null 2>&1 || ref="origin/HEAD"
  local manifest
  manifest="$(git -C "$DIR" show "$ref:.claude-plugin/marketplace.json" 2>/dev/null)" || return 1
  printf '%s' "$manifest" | python3 -c '
import json, sys
data = json.load(sys.stdin)
for plugin in data.get("plugins", []):
    name = plugin.get("name", "")
    if name:
        print(name)
' | while read -r name; do
    [ -n "$name" ] || continue
    version="$(git -C "$DIR" show "$ref:plugins/$name/.claude-plugin/plugin.json" 2>/dev/null \
      | python3 -c '
import json, sys
try:
    print(json.load(sys.stdin).get("version", ""))
except Exception:
    pass
' 2>/dev/null)"
    if [ -z "$version" ]; then
      version="$(printf '%s' "$manifest" | python3 -c '
import json, sys
data = json.load(sys.stdin)
for plugin in data.get("plugins", []):
    if plugin.get("name") == sys.argv[1]:
        print(plugin.get("version", ""))
        break
' "$name" 2>/dev/null)"
    fi
    [ -n "$version" ] && printf '%s %s\n' "$name" "$version"
  done
}

installed_versions() {
  claude plugin list --json 2>/dev/null | python3 -c '
import json, sys
try:
    data = json.load(sys.stdin)
except Exception:
    sys.exit(0)
rows = data if isinstance(data, list) else data.get("plugins", [])
for row in rows:
    name = row.get("id", "")
    version = row.get("version", "")
    if name and version:
        print("%s %s" % (name, version))
'
}

if [ "$STATUS" -eq 1 ]; then
  say "installed:"
  installed_versions | sed 's/^/  /'
  say ""
  say "available:"
  available_versions | sed 's/^/  /' || say "  (the repository could not be reached)"
  exit 0
fi

if [ "$FORCE" -eq 0 ] && [ "$(last_check_age_hours)" -lt "$THROTTLE_HOURS" ]; then
  exit 0
fi

touch_check

AVAILABLE="$(available_versions)" || fail "the repository could not be reached"
INSTALLED="$(installed_versions)"

# -------------------------------------------------------------- what is old

OUTDATED=""
while read -r name version; do
  [ -n "$name" ] || continue
  case "$name" in
    "$PREFIX"*) ;;
    *) continue ;;
  esac
  current="$(printf '%s\n' "$INSTALLED" | awk -v id="$name@$MARKETPLACE" '$1 == id {print $2; exit}')"
  [ -n "$current" ] || continue
  # "0.10.0" is newer than "0.9.0": the version order is not the string order.
  if [ "$(printf '%s\n%s\n' "$current" "$version" | sort -V | tail -1)" = "$version" ] \
     && [ "$current" != "$version" ]; then
    OUTDATED="$OUTDATED $name:$current->$version"
  fi
done <<EOF
$AVAILABLE
EOF

if [ -z "$OUTDATED" ]; then
  exit 0
fi

note "outdated:$OUTDATED"

# ------------------------------------------------------------- the update

# The marketplace first: the plugin versions live in its manifest, and a
# plugin that is not in the catalog cannot be updated.
if ! claude plugin marketplace update "$MARKETPLACE" >/dev/null 2>&1; then
  fail "the marketplace could not be updated"
fi

changed=""
for item in $OUTDATED; do
  name="${item%%:*}"
  versions="${item#*:}"
  from="${versions%%->*}"
  to="${versions##*->}"
  if claude plugin update "$name@$MARKETPLACE" -y >/dev/null 2>&1 \
     || claude plugin update "$name@$MARKETPLACE" >/dev/null 2>&1; then
    changed="$changed $name $from -> $to"
    note "updated: $name $from -> $to"
  else
    note "could not update: $name $from -> $to"
  fi
done

if [ -z "$changed" ]; then
  exit 0
fi

say "El workflow se actualizó al abrir la sesión:$changed"
say "Se aplica del todo al reiniciar Claude Code."
