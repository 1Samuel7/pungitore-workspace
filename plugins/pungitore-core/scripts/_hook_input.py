#!/usr/bin/env python3
"""Print one field from the hook JSON arriving on stdin.

    _hook_input.py tool_input.file_path

Prints the value and exits 0. Exits 0 with no output when the field is absent
or the payload is not JSON — a hook that cannot read its input must not block
work, so the callers treat "empty" as "nothing to judge".
"""
import json
import sys

if len(sys.argv) < 2:
    sys.exit(0)

path = sys.argv[1].split(".")

try:
    with open(0, encoding="utf-8") as handle:
        data = json.load(handle)
except Exception:  # noqa: BLE001 - malformed input is not our problem to fix
    sys.exit(0)

current = data
for part in path:
    if isinstance(current, dict) and part in current:
        current = current[part]
    else:
        sys.exit(0)

if isinstance(current, bool):
    print("true" if current else "false")
elif isinstance(current, (str, int, float)):
    print(current)
elif isinstance(current, list):
    print("\n".join(str(item) for item in current))
else:
    print(json.dumps(current))
