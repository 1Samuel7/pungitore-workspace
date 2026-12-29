#!/usr/bin/env bash
# read-option.sh <optionName> [pluginName]
#
# Prints the value of a plugin option, as the user configured it.
#
# Two channels, in order:
#
#   1. $CLAUDE_PLUGIN_OPTION_<KEY>, uppercased — the environment channel the
#      manifest's options reach.
#   2. the `pluginConfigs` entry in the settings file, which is where
#      `claude plugin configure` stores what the user chose.
#
# Unlike `read-toggle.sh`, which answers only true or false, this prints the
# value as it was given — a path, a number, a word. An option that was never
# set prints nothing and exits 0; the caller decides what an empty one means.
set -uo pipefail

# The Python of this machine: python3 on Linux, python on Windows. An
# interpreter that is not there means the fallback is not there either, and
# that is not a reason to fail.
PY="$(command -v python3 2>/dev/null || command -v python 2>/dev/null || true)"

option="${1:-}"
plugin="${2:-pungitore-core}"

[ -n "$option" ] || exit 0

upper="$(printf '%s' "$option" | tr '[:lower:]' '[:upper:]')"
env_name="CLAUDE_PLUGIN_OPTION_$upper"
from_env="${!env_name:-}"
if [ -n "$from_env" ]; then
  printf '%s\n' "$from_env"
  exit 0
fi

settings_files=()
project="${CLAUDE_PROJECT_DIR:-}"
[ -n "$project" ] && settings_files+=("$project/.claude/settings.local.json" "$project/.claude/settings.json")
settings_files+=("${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json")

read_with_jq() {
  local file="$1"
  jq -r --arg p "$plugin" --arg o "$option" '
    (.pluginConfigs // {}) | to_entries[]?
    | select(.key | startswith($p + "@"))
    | .value.options
    | select(has($o))
    | .[$o] | tostring
  ' "$file" 2>/dev/null | head -1
}

read_with_python() {
  [ -n "$PY" ] || return 0
  "$PY" - "$file" "$plugin" "$option" <<'PY' 2>/dev/null
import json
import sys

settings_file, plugin, option = sys.argv[1:4]
try:
    with open(settings_file, encoding="utf-8") as handle:
        data = json.load(handle)
except Exception:
    sys.exit(0)

for key, config in (data.get("pluginConfigs") or {}).items():
    if key.split("@")[0] != plugin:
        continue
    value = (config.get("options") or {}).get(option)
    if value is not None:
        print(value if isinstance(value, str) else json.dumps(value))
        break
PY
}

for file in "${settings_files[@]}"; do
  [ -f "$file" ] || continue
  if command -v jq >/dev/null 2>&1; then
    value="$(read_with_jq "$file")"
  else
    value="$(read_with_python "$file")"
  fi
  if [ -n "$value" ]; then
    printf '%s\n' "$value"
    exit 0
  fi
done

exit 0
