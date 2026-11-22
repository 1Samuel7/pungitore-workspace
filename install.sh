#!/bin/sh
# Install the Herdr half of this repository into Herdr's home.
#
#   git clone https://github.com/1Samuel7/pungitore-workspace.git
#   cd pungitore-workspace
#   ./install.sh
#
# This is the path for someone who wants the mods, the layout, the themes, the
# keys and the settings, but not the Claude Code plugins. It reads the same
# files the plugin's own installer reads — the setup inside
# plugins/pungitore-herdr/ — so the two paths cannot drift apart.
#
# Herdr reads everything from ~/.config/herdr-app (HERDR_APP_HOME picks
# another). What was there before is kept in a timestamped folder, and mods of
# your own that this repository does not have are left alone.
#
# Herdr has to be running for the new layout to show up; the app applies the
# layout and the keys as they change, and the mods reload themselves.
set -eu

here="$(cd "$(dirname "$0")" && pwd)"
setup="$here/plugins/pungitore-herdr/scripts/install-setup.sh"

if [ ! -x "$setup" ] && [ ! -f "$setup" ]; then
  echo "There is no setup at $setup. Is this a full clone of the repository?" >&2
  exit 1
fi

exec "$setup" "$@"
