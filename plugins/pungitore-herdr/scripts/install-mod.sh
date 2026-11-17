#!/usr/bin/env bash
# install-mod.sh — put the panel mod where Herdr looks for mods.
#
# Herdr loads a mod from ~/.config/herdr-app/mods/<name>/. The mod ships with
# the plugin, but the plugin's install directory changes on every update, so
# the copy Herdr runs from has to be a copy, not a link to it.
#
#   install-mod.sh            install or update the panel
#   install-mod.sh --remove   take it away again
set -uo pipefail

PLUGIN_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_HOME="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"
TARGET="$APP_HOME/mods/pungitore-panel"

remove() {
  if [ -d "$TARGET" ]; then
    rm -rf "$TARGET"
    echo "removed: $TARGET"
  else
    echo "nothing to remove at $TARGET"
  fi
}

if [ "${1:-}" = "--remove" ]; then
  remove
  exit 0
fi

if ! command -v herdr-app >/dev/null 2>&1; then
  echo "herdr-app is not on the PATH. Is Herdr installed?" >&2
  exit 1
fi

mkdir -p "$TARGET"
cp "$PLUGIN_DIR/mod/main.js" "$TARGET/main.js"
cp "$PLUGIN_DIR/mod/mod.json" "$TARGET/mod.json"

# Herdr's own check is the authority on whether a mod loads.
if ! herdr-app check "$TARGET" >/dev/null 2>&1; then
  echo "the mod did not pass herdr-app check:" >&2
  herdr-app check "$TARGET" >&2
  exit 1
fi

echo "installed: $TARGET"
echo "Herdr reloads mods when their files change; the panel appears on the right."
