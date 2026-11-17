#!/usr/bin/env python3
"""Print one field from the hook JSON.

    _hook_input.py <path>                the JSON arrives on stdin
    _hook_input.py --file <file> <path>  the JSON is in <file>

Prints the value and exits 0. Exits 0 with no output when the field is absent
or the payload is not JSON — a hook that cannot read its input must not block
work, so the callers treat "empty" as "nothing to judge".

stdin can only be read once, so a hook that needs two fields reads the
payload into a file and passes --file. See hook-field.sh.
"""
import json
import sys


def load(source):
    """Return the parsed payload, or None when it cannot be read."""
    try:
        if source:
            with open(source, encoding="utf-8") as handle:
                return json.load(handle)
        with open(0, encoding="utf-8") as handle:
            return json.load(handle)
    except Exception:  # noqa: BLE001 - malformed input is not our problem to fix
        return None


def main(argv):
    source = None
    rest = argv
    if len(argv) >= 3 and argv[0] == "--file":
        source = argv[1]
        rest = argv[2:]
    if not rest:
        sys.exit(0)

    data = load(source)
    if data is None:
        sys.exit(0)

    current = data
    for part in rest[0].split("."):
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


if __name__ == "__main__":
    main(sys.argv[1:])
