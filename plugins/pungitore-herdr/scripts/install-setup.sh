#!/usr/bin/env bash
# install-setup.sh — put the Herdr setup where Herdr looks for it.
#
# The setup is the mods, the layout, the themes, the key bindings and the
# settings. They ship inside the plugin, but the plugin's install directory
# changes on every update, so what Herdr runs from has to be a copy, not a
# link to it.
#
#   install-setup.sh             install or update the setup
#   install-setup.sh --dry-run   say what would happen, change nothing
#   install-setup.sh --remove    take the mods away again
#
# A mod is copied whole: the mods draw their own SVG art, and the path they
# use for it is relative to Herdr's app home, not to the mod. The type
# declarations are left out: the runtime rewrites them on every run, so a
# copy of them could only ever be the stale one.
set -uo pipefail

PLUGIN_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MODS_DIR="$PLUGIN_DIR/mods"
WORKSPACE_DIR="$PLUGIN_DIR/workspace"
APP_HOME="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"

DRY_RUN=0

say() { printf '%s\n' "$*"; }

# The mods this setup owns, and nothing else. A mod of the user's own that
# the setup does not have is left alone.
owned_mods() {
  [ -d "$MODS_DIR" ] || return 0
  for dir in "$MODS_DIR"/*/; do
    [ -d "$dir" ] || continue
    basename "$dir"
  done
}

# The mods this setup used to own and no longer does. A renamed mod would
# otherwise leave its old copy behind in the app home, where Herdr would keep
# loading a panel the layout no longer asks for.
retired_mods() {
  echo "herdr-help"
}

copy_mod() {
  # copy_mod <source dir> <target dir>
  mkdir -p "$2"
  cp -R "$1/." "$2/"
  find "$2" -name '*.d.ts' -delete 2>/dev/null || true
}

backup_path() {
  # backup_path <relative path under the app home>
  mkdir -p "$(dirname "$BACKUP_DIR/$1")"
  cp -R "$APP_HOME/$1" "$BACKUP_DIR/$1"
}

remove() {
  for name in $(owned_mods); do
    target="$APP_HOME/mods/$name"
    if [ -d "$target" ]; then
      rm -rf "$target"
      say "removed: $target"
    else
      say "nothing to remove at $target"
    fi
  done
  say ""
  say "The layout, the themes, the keys and the settings were left in place."
}

if [ "${1:-}" = "--remove" ]; then
  remove
  exit 0
fi

if [ "${1:-}" = "--dry-run" ]; then
  DRY_RUN=1
elif [ -n "${1:-}" ]; then
  say "usage: install-setup.sh [--dry-run|--remove]" >&2
  exit 2
fi

if [ ! -d "$APP_HOME" ]; then
  say "There is no $APP_HOME yet. Install Herdr first (https://herdr.dev), run it" >&2
  say "once, and try again." >&2
  exit 1
fi

if [ ! -d "$MODS_DIR" ] || [ ! -d "$WORKSPACE_DIR" ]; then
  say "This plugin does not carry the setup: $MODS_DIR or $WORKSPACE_DIR is missing." >&2
  exit 1
fi

STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_DIR="$APP_HOME/.backup-$STAMP"

if [ "$DRY_RUN" -eq 1 ]; then
  say "Dry run. Nothing is written. This is what would happen:"
  say ""
  say "  mods      $(owned_mods | tr '\n' ' ')"
  say "  retired   $(retired_mods | tr '\n' ' ')"
  say "  layout    layouts/herdr.json"
  say "  themes    $(cd "$WORKSPACE_DIR/themes" 2>/dev/null && ls -1 | tr '\n' ' ')"
  say "  keys      keys.json"
  say "  settings  settings.json"
  say ""
  say "  the copies already there would be kept in $BACKUP_DIR"
  exit 0
fi

# Keep a copy of everything this setup is about to write over, so that the
# change can be undone by hand.
mkdir -p "$BACKUP_DIR/mods" "$BACKUP_DIR/layouts" "$BACKUP_DIR/themes"
for file in keys.json settings.json; do
  [ -e "$APP_HOME/$file" ] && cp "$APP_HOME/$file" "$BACKUP_DIR/$file" || true
done
[ -e "$APP_HOME/layouts/herdr.json" ] && cp "$APP_HOME/layouts/herdr.json" "$BACKUP_DIR/layouts/herdr.json" || true
for theme in "$WORKSPACE_DIR/themes"/*.json; do
  [ -e "$theme" ] || continue
  name="$(basename "$theme")"
  [ -e "$APP_HOME/themes/$name" ] && cp "$APP_HOME/themes/$name" "$BACKUP_DIR/themes/$name" || true
done
for name in $(owned_mods); do
  [ -d "$APP_HOME/mods/$name" ] && cp -R "$APP_HOME/mods/$name" "$BACKUP_DIR/mods/$name" || true
done
# The type declarations in the backup are stale by definition.
find "$BACKUP_DIR" -name '*.d.ts' -delete 2>/dev/null || true

# The mods this setup no longer has: their copies go, so the app home holds
# only what the layout asks for.
for name in $(retired_mods); do
  target="$APP_HOME/mods/$name"
  if [ -d "$target" ]; then
    rm -rf "$target"
    say "removed: $target (a mod this setup no longer has)"
  fi
done

# The mods: each one from the plugin replaces the one of the same name.
for name in $(owned_mods); do
  target="$APP_HOME/mods/$name"
  rm -rf "$target"
  copy_mod "$MODS_DIR/$name" "$target"
  say "installed: $target"
done

mkdir -p "$APP_HOME/layouts" "$APP_HOME/themes"
cp "$WORKSPACE_DIR/layouts/herdr.json" "$APP_HOME/layouts/herdr.json"
say "installed: $APP_HOME/layouts/herdr.json"
cp -R "$WORKSPACE_DIR/themes/." "$APP_HOME/themes/"
say "installed: $APP_HOME/themes/"
cp "$WORKSPACE_DIR/keys.json" "$APP_HOME/keys.json"
say "installed: $APP_HOME/keys.json"
cp "$WORKSPACE_DIR/settings.json" "$APP_HOME/settings.json"
say "installed: $APP_HOME/settings.json"

# Herdr's own check is the authority on whether a mod loads.
if command -v herdr-app >/dev/null 2>&1; then
  for name in $(owned_mods); do
    if ! herdr-app check "$APP_HOME/mods/$name" >/dev/null 2>&1; then
      say "" >&2
      say "the $name mod did not pass herdr-app check:" >&2
      herdr-app check "$APP_HOME/mods/$name" >&2
      exit 1
    fi
  done
  say ""
  say "Every mod passed herdr-app check."
else
  say ""
  say "herdr-app is not on the PATH, so no mod was checked. Is Herdr installed?"
fi

say ""
say "Installed into $APP_HOME"
say "What was there before is in $BACKUP_DIR"
say ""
say "Now show the layout:"
say ""
say "  herdr-app do layout.switch '{\"name\": \"herdr\"}'"
