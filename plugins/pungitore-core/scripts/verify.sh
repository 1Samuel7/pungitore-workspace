#!/usr/bin/env bash
# Discover and run the project's verify command — typecheck first, then tests.
#
#   verify.sh --print   print the commands that would run, then exit
#   verify.sh           run them; exit non-zero on the first failure
#   verify.sh <dir>     look in <dir> instead of the current directory
#
# Discovery, first match wins:
#   .pungitore/verify.sh    an executable script the project provides
#   .pungitore/verify       a file holding one command line
#   package.json            npm run typecheck && npm test (whichever exist)
#   Makefile                make typecheck && make test (whichever exist)
#   justfile                just test
#   pyproject.toml          pytest
#   Cargo.toml              cargo test
#   go.mod                  go test ./...
#   (nothing matches)       nothing to verify
#
# A project that has no verify command is not a failing project. The script
# exits 0 in that case, because a rule that blocks legitimate work is worse
# than no rule at all.
set -uo pipefail

workdir="$PWD"
if [ "${1:-}" != "" ] && [ "${1:-}" != "--print" ]; then
  workdir="$1"
fi
cd "$workdir" 2>/dev/null || exit 0

CMDS=()
SOURCE="none"

json_has_script() {
  # json_has_script <package.json> <script name>
  [ -f "$1" ] || return 1
  if command -v jq >/dev/null 2>&1; then
    jq -e --arg n "$2" '.scripts[$n] != null' "$1" >/dev/null 2>&1
  else
    grep -Eq "\"$2\"[[:space:]]*:" "$1"
  fi
}

if [ -x ".pungitore/verify.sh" ]; then
  CMDS=("./.pungitore/verify.sh")
  SOURCE=".pungitore/verify.sh"
elif [ -f ".pungitore/verify" ]; then
  CMDS=("bash .pungitore/verify")
  SOURCE=".pungitore/verify"
elif [ -f "package.json" ]; then
  for s in typecheck type-check check-types; do
    json_has_script package.json "$s" && CMDS+=("npm run $s")
  done
  json_has_script package.json "test" && CMDS+=("npm test")
  json_has_script package.json "check" && CMDS+=("npm run check")
  [ "${#CMDS[@]}" -gt 0 ] && SOURCE="package.json"
elif [ -f "Makefile" ] || [ -f "makefile" ]; then
  mk="Makefile"; [ -f "$mk" ] || mk="makefile"
  grep -Eq '^typecheck:' "$mk" && CMDS+=("make typecheck")
  grep -Eq '^test:' "$mk" && CMDS+=("make test")
  [ "${#CMDS[@]}" -gt 0 ] && SOURCE="$mk"
elif [ -f "justfile" ] || [ -f "Justfile" ]; then
  jf="justfile"; [ -f "$jf" ] || jf="Justfile"
  grep -Eq '^test' "$jf" && CMDS+=("just test")
  [ "${#CMDS[@]}" -gt 0 ] && SOURCE="$jf"
elif [ -f "pyproject.toml" ] || [ -f "pytest.ini" ] || [ -f "tox.ini" ]; then
  command -v pytest >/dev/null 2>&1 && CMDS+=("pytest")
  [ "${#CMDS[@]}" -gt 0 ] && SOURCE="python project"
elif [ -f "Cargo.toml" ]; then
  CMDS=("cargo test")
  SOURCE="Cargo.toml"
elif [ -f "go.mod" ]; then
  CMDS=("go test ./...")
  SOURCE="go.mod"
fi

if [ "${#CMDS[@]}" -eq 0 ]; then
  echo "verify: nothing to verify in $workdir (no verify command discovered)"
  exit 0
fi

if [ "${1:-}" = "--print" ]; then
  echo "source: $SOURCE"
  printf 'cmd: %s\n' "${CMDS[@]}"
  exit 0
fi

for cmd in "${CMDS[@]}"; do
  echo "verify: running '$cmd'"
  if ! bash -c "$cmd"; then
    echo "verify: FAILED at '$cmd'"
    exit 1
  fi
done

echo "verify: all green (${SOURCE})"
exit 0
