#!/usr/bin/env bash
# install-mod.sh — put the Pungitore mods where Herdr looks for mods.
#
# Herdr loads a mod from ~/.config/herdr-app/mods/<name>/. The mods ship with
# the plugin, but the plugin's install directory changes on every update, so the
# copy Herdr runs from has to be a copy, not a link to it.
#
#   install-mod.sh            install or update the mods
#   install-mod.sh --remove   take them away again
set -uo pipefail

PLUGIN_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MODS_DIR="$PLUGIN_DIR/mods"
APP_HOME="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"

remove() {
  for dir in "$MODS_DIR"/*/; do
    name="$(basename "$dir")"
    target="$APP_HOME/mods/$name"
    if [ -d "$target" ]; then
      rm -rf "$target"
      echo "removed: $target"
    else
      echo "nothing to remove at $target"
    fi
  done
}

if [ "${1:-}" = "--remove" ]; then
  remove
  exit 0
fi

if ! command -v herdr-app >/dev/null 2>&1; then
  echo "herdr-app is not on the PATH. Is Herdr installed?" >&2
  exit 1
fi

for dir in "$MODS_DIR"/*/; do
  name="$(basename "$dir")"
  target="$APP_HOME/mods/$name"

  mkdir -p "$target"
  cp "$dir/main.js" "$target/main.js"
  cp "$dir/mod.json" "$target/mod.json"

  # Herdr's own check is the authority on whether a mod loads.
  if ! herdr-app check "$target" >/dev/null 2>&1; then
    echo "the $name mod did not pass herdr-app check:" >&2
    herdr-app check "$target" >&2
    exit 1
  fi
  echo "installed: $target"
done

echo "Herdr reloads mods when their files change; the panel appears on the right."
