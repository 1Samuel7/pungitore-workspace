#!/usr/bin/env bash
# read-toggle.sh <optionName> [pluginName]
#
# Reads a plugin option out of the settings file, where `claude plugin configure`
# stores what the user chose. Prints "true" or "false".
#
# This is the fallback for toggle.sh. A missing settings file, a missing option,
# or a missing jq and python3 all mean "on".
set -uo pipefail

# The Python of this machine: python3 on Linux, python on Windows. An
# interpreter that is not there means the fallback is not there either, and
# that is not a reason to fail.
PY="$(command -v python3 2>/dev/null || command -v python 2>/dev/null || true)"

option="${1:-}"
plugin="${2:-pungitore-core}"

[ -n "$option" ] || { echo true; exit 0; }

settings_files=()
project="${CLAUDE_PROJECT_DIR:-}"
[ -n "$project" ] && settings_files+=("$project/.claude/settings.local.json" "$project/.claude/settings.json")
settings_files+=("${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json")

read_with_jq() {
  local file="$1"
  # `has($o)` rather than `// empty`: jq's `//` operator treats `false` as
  # absent, so a rule switched off would read as missing and come back on.
  jq -r --arg p "$plugin" --arg o "$option" '
    (.pluginConfigs // {}) | to_entries[]?
    | select(.key | startswith($p + "@"))
    | .value.options
    | select(has($o))
    | .[$o]
  ' "$file" 2>/dev/null | head -1
}

read_with_python() {
  local file="$1"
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
        print("true" if value in (True, "true", "True", "1") else "false")
        break
PY
}

value=""
for file in "${settings_files[@]}"; do
  [ -f "$file" ] || continue
  if command -v jq >/dev/null 2>&1; then
    value="$(read_with_jq "$file")"
  else
    value="$(read_with_python "$file")"
  fi
  [ -n "$value" ] && break
done

case "$(printf '%s' "$value" | tr '[:upper:]' '[:lower:]')" in
  false | 0 | off | no) echo false ;;
  *) echo true ;;
esac
