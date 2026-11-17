#!/usr/bin/env bash
# toggle.sh <optionKey>
#
# Prints "true" or "false" for a plugin option.
#
# Two channels, in order:
#
#   1. $CLAUDE_PLUGIN_OPTION_<KEY>, uppercased — exported to every hook
#      process for every option the manifest declares.
#   2. the `pluginConfigs` entry in the settings file, which is where
#      `claude plugin configure` stores what the user chose.
#
# The first channel is the documented one. The second exists because a
# ${user_config.*} placeholder inside a hook's args makes Claude Code drop the
# whole hook when the value is unset — and a rule that silently stops existing
# is worse than no rule at all. Reading the value from the environment cannot
# fail that way.
#
# The rule is ON unless it was deliberately turned off.
set -uo pipefail

option="${1:-}"
[ -n "$option" ] || { echo true; exit 0; }

upper="$(printf '%s' "$option" | tr '[:lower:]' '[:upper:]')"
env_name="CLAUDE_PLUGIN_OPTION_$upper"

from_env="$(printf '%s' "${!env_name:-}" | tr '[:upper:]' '[:lower:]')"
case "$from_env" in
  true | 1 | on | yes)
    echo true
    exit 0
    ;;
  false | 0 | off | no)
    echo false
    exit 0
    ;;
esac

# Fall back to the stored settings.
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
stored="$("$script_dir/read-toggle.sh" "$option" 2>/dev/null || true)"
case "$(printf '%s' "$stored" | tr '[:upper:]' '[:lower:]')" in
  false | 0 | off | no) echo false ;;
  *) echo true ;;
esac
