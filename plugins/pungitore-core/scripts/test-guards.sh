#!/usr/bin/env bash
# test-guards.sh — exercise the four Hard Rules against synthetic hook input.
#
# Each case feeds the hook script the JSON a hook would really receive and
# checks what comes back. A rule that blocks legitimate work is worse than no
# rule at all, so the "must allow" cases matter as much as the "must deny" ones.
#
#   bash plugins/pungitore-core/scripts/test-guards.sh
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

pass=0
fail=0

ok()   { pass=$((pass + 1)); printf '  ok   %s\n' "$1"; }
bad()  { fail=$((fail + 1)); printf '  FAIL %s\n' "$1"; [ -n "${2:-}" ] && printf '       %s\n' "$2"; }

# check <label> <expect: deny|allow> <script> <hook json> [args...]
check() {
  local label="$1" expect="$2" script="$3" json="$4"
  shift 4
  local out rc
  out="$(printf '%s' "$json" | bash "$SCRIPT_DIR/$script" "$@" 2>/dev/null)"
  rc=$?
  if [ "$expect" = "deny" ]; then
    if printf '%s' "$out" | grep -q '"permissionDecision":"deny"'; then
      ok "$label (denied)"
    else
      bad "$label (expected deny)" "got: ${out:-<nothing>} (rc=$rc)"
    fi
  else
    if [ -z "$out" ]; then
      ok "$label (allowed)"
    else
      bad "$label (expected allow)" "got: $out"
    fi
  fi
}

echo "rule 1: never write or edit a secret file"
check ".env is denied"                 deny  guard-no-secrets.sh '{"tool_name":"Write","tool_input":{"file_path":"/proj/.env"}}'
check ".env.production is denied"       deny  guard-no-secrets.sh '{"tool_name":"Write","tool_input":{"file_path":"/proj/.env.production"}}'
check "server.pem is denied"           deny  guard-no-secrets.sh '{"tool_name":"Write","tool_input":{"file_path":"/proj/certs/server.pem"}}'
check "id_rsa is denied"               deny  guard-no-secrets.sh '{"tool_name":"Write","tool_input":{"file_path":"/home/u/.ssh/id_rsa"}}'
check "credentials.json is denied"     deny  guard-no-secrets.sh '{"tool_name":"Write","tool_input":{"file_path":"/proj/credentials.json"}}'
check "src/index.ts is allowed"        allow guard-no-secrets.sh '{"tool_name":"Write","tool_input":{"file_path":"/proj/src/index.ts"}}'
check "environment.ts is allowed"      allow guard-no-secrets.sh '{"tool_name":"Write","tool_input":{"file_path":"/proj/src/environment.ts"}}'
check "malformed input is allowed"     allow guard-no-secrets.sh 'not json at all'
check "empty input is allowed"         allow guard-no-secrets.sh '{}'

echo "rule 2: TODO.md changes only through the to-do tool"
check "TODO.md is denied"              deny  guard-todo-md.sh '{"tool_name":"Write","tool_input":{"file_path":"/proj/TODO.md"}}'
check "nested TODO.md is denied"       deny  guard-todo-md.sh '{"tool_name":"Edit","tool_input":{"file_path":"/proj/docs/TODO.md"}}'
check "TODO.md.bak is allowed"         allow guard-todo-md.sh '{"tool_name":"Write","tool_input":{"file_path":"/proj/TODO.md.bak"}}'
check "README.md is allowed"           allow guard-todo-md.sh '{"tool_name":"Write","tool_input":{"file_path":"/proj/README.md"}}'

echo "rule 3: never commit to main"
mkdir -p "$WORK/repo" && cd "$WORK/repo" && git init -q -b main . && git -c user.email=t@t -c user.name=t commit -q --allow-empty -m init
cd "$WORK/repo" && git checkout -q -b feature/x
cd "$WORK" || exit 1

check "commit on a feature branch is allowed" allow guard-no-main-commit.sh '{"tool_name":"Bash","tool_input":{"command":"git commit -m wip"}}'
check "a command that is not a commit is allowed" allow guard-no-main-commit.sh '{"tool_name":"Bash","tool_input":{"command":"git status"}}'

# on main the same command must be denied
out="$(cd "$WORK/repo" && git checkout -q main && printf '%s' '{"tool_name":"Bash","tool_input":{"command":"git commit -m wip"}}' | CLAUDE_PROJECT_DIR="$WORK/repo" bash "$SCRIPT_DIR/guard-no-main-commit.sh" 2>/dev/null)"
if printf '%s' "$out" | grep -q '"permissionDecision":"deny"'; then
  ok "commit on main is denied"
else
  bad "commit on main is denied" "got: ${out:-<nothing>}"
fi

echo "rule 4: typecheck and tests must pass before a turn ends"
mkdir -p "$WORK/failing/.pungitore"
printf '#!/usr/bin/env bash\necho "typecheck: ok"\nexit 1\n' > "$WORK/failing/.pungitore/verify.sh"
chmod +x "$WORK/failing/.pungitore/verify.sh"
git -C "$WORK/failing" init -q -b main . 2>/dev/null
git -C "$WORK/failing" add -A >/dev/null 2>&1
git -C "$WORK/failing" -c user.email=t@t -c user.name=t commit -q -m init >/dev/null 2>&1

# a dirty tree with a failing verify must block the turn
touch "$WORK/failing/changed.txt"
out="$(printf '%s' '{"stop_hook_active":false}' | CLAUDE_PROJECT_DIR="$WORK/failing" bash "$SCRIPT_DIR/guard-verify-before-end.sh" 2>&1)"
rc=$?
if [ "$rc" -eq 2 ]; then
  ok "failing verify blocks the turn (exit 2)"
else
  bad "failing verify blocks the turn" "rc=$rc out=${out:-<nothing>}"
fi

printf '#!/usr/bin/env bash\necho "typecheck: ok"\nexit 0\n' > "$WORK/failing/.pungitore/verify.sh"
chmod +x "$WORK/failing/.pungitore/verify.sh"
out="$(printf '%s' '{"stop_hook_active":false}' | CLAUDE_PROJECT_DIR="$WORK/failing" bash "$SCRIPT_DIR/guard-verify-before-end.sh" 2>&1)"
rc=$?
if [ "$rc" -eq 0 ]; then
  ok "passing verify lets the turn end"
else
  bad "passing verify lets the turn end" "rc=$rc out=${out:-<nothing>}"
fi

out="$(printf '%s' '{"stop_hook_active":true}' | CLAUDE_PROJECT_DIR="$WORK/failing" bash "$SCRIPT_DIR/guard-verify-before-end.sh" 2>&1)"
rc=$?
if [ "$rc" -eq 0 ]; then
  ok "already-blocked turn is not blocked again"
else
  bad "already-blocked turn is not blocked again" "rc=$rc"
fi

# a clean tree has nothing to verify, even when verify would fail
rm -f "$WORK/failing/changed.txt"
git -C "$WORK/failing" add -A >/dev/null 2>&1
git -C "$WORK/failing" -c user.email=t@t -c user.name=t commit -q -m clean >/dev/null 2>&1
printf '#!/usr/bin/env bash\nexit 1\n' > "$WORK/failing/.pungitore/verify.sh"
chmod +x "$WORK/failing/.pungitore/verify.sh"
git -C "$WORK/failing" add -A >/dev/null 2>&1
git -C "$WORK/failing" -c user.email=t@t -c user.name=t commit -q -m failing-verify >/dev/null 2>&1
out="$(printf '%s' '{"stop_hook_active":false}' | CLAUDE_PROJECT_DIR="$WORK/failing" bash "$SCRIPT_DIR/guard-verify-before-end.sh" 2>&1)"
rc=$?
if [ "$rc" -eq 0 ]; then
  ok "clean tree is not verified"
else
  bad "clean tree is not verified" "rc=$rc out=${out:-<nothing>}"
fi

echo "the toggle"
check "toggle off lets the secret through" allow guard-no-secrets.sh '{"tool_name":"Write","tool_input":{"file_path":"/proj/.env"}}' false
check "toggle on still denies"               deny  guard-no-secrets.sh '{"tool_name":"Write","tool_input":{"file_path":"/proj/.env"}}' true
check "no toggle means the rule is on"       deny  guard-no-secrets.sh '{"tool_name":"Write","tool_input":{"file_path":"/proj/.env"}}'
check "toggle off lets TODO.md through"      allow guard-todo-md.sh '{"tool_name":"Write","tool_input":{"file_path":"/proj/TODO.md"}}' false
check "toggle off lets the commit through"   allow guard-no-main-commit.sh '{"tool_name":"Bash","tool_input":{"command":"git commit -m wip"}}' false

echo
echo "passed: $pass   failed: $fail"
[ "$fail" -eq 0 ]
