#!/usr/bin/env bash
# test-guards.sh — exercise the four Hard Rules against synthetic hook input.
#
# Each case feeds the hook script the JSON a hook would really receive and
# checks what comes back. A rule that blocks legitimate work is worse than no
# rule at all, so the "must allow" cases matter as much as the "must deny" ones.
#
# The toggles are set through $CLAUDE_PLUGIN_OPTION_<KEY>, which is how
# Claude Code exports them to a hook process. The settings fallback is
# neutralised with CLAUDE_CONFIG_DIR so the machine's own settings cannot
# influence a test — and with CLAUDE_PROJECT_DIR, because read-toggle.sh reads
# the project's settings before the user's, so a machine whose project
# configures the plugin would otherwise decide what a test reads.
#
#   bash plugins/pungitore-core/scripts/test-guards.sh
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

export CLAUDE_CONFIG_DIR="$WORK/empty-config"
mkdir -p "$CLAUDE_CONFIG_DIR"

# An empty project, so the settings fallback finds nothing there.
export CLAUDE_PROJECT_DIR="$WORK/empty-project"
mkdir -p "$CLAUDE_PROJECT_DIR"

pass=0
fail=0

ok()  { pass=$((pass + 1)); printf '  ok   %s\n' "$1"; }
bad() { fail=$((fail + 1)); printf '  FAIL %s\n' "$1"; [ -n "${2:-}" ] && printf '       %s\n' "$2"; }

# check <label> <expect: deny|allow> <script> <hook json> [VAR=VALUE ...]
check() {
  local label="$1" expect="$2" script="$3" json="$4"
  shift 4
  local out rc
  out="$(printf '%s' "$json" | env "$@" bash "$SCRIPT_DIR/$script" 2>/dev/null)"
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

# json_string <text> — the text as a JSON string: quotes and newlines escaped.
json_string() {
  local s="$1"
  s="${s//\\/\\\\}"
  s="${s//\"/\\\"}"
  s="${s//$'\n'/\\n}"
  s="${s//$'\t'/\\t}"
  s="${s//$'\r'/\\r}"
  printf '"%s"' "$s"
}

# json_bash <command> <cwd> — the payload a Bash hook really receives.
json_bash() {
  printf '{"tool_name":"Bash","tool_input":{"command":%s},"cwd":%s}' \
    "$(json_string "$1")" "$(json_string "$2")"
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

# The same rule, on the Bash path: a command that writes TODO.md by hand.
bash_case() {
  local label="$1" expect="$2" command="$3"
  bash_case_at "$label" "$expect" "$command" "/proj"
}

# bash_case_at <label> <expect: deny|allow> <command> <cwd>
bash_case_at() {
  local label="$1" expect="$2" command="$3" cwd="$4"
  check "$label" "$expect" guard-todo-md-bash.sh "$(json_bash "$command" "$cwd")"
}

bash_case "a redirect onto TODO.md is denied"        deny  'echo x >> TODO.md'
bash_case "a truncation of TODO.md is denied"        deny  'echo x > TODO.md'
bash_case "a redirect with a file descriptor is denied" deny 'echo x 2> TODO.md'
bash_case "a redirect into a nested TODO.md is denied" deny 'echo x >> docs/TODO.md'
bash_case "tee onto TODO.md is denied"               deny  'tee -a TODO.md'
bash_case "sed in place on TODO.md is denied"        deny  "sed -i 's/a/b/' TODO.md"
bash_case "a copy onto TODO.md is denied"            deny  'cp notes.md TODO.md'
bash_case "a move onto TODO.md is denied"            deny  'mv notes.md TODO.md'
bash_case "the removal of TODO.md is denied"         deny  'rm TODO.md'
bash_case "a truncation to zero is denied"           deny  'truncate -s 0 TODO.md'
bash_case "a git checkout of TODO.md is denied"       deny  'git checkout -- TODO.md'
bash_case "a git restore of TODO.md is denied"       deny  'git restore TODO.md'
bash_case "a write after another command is denied"  deny  'git add -A && echo x >> TODO.md'
bash_case "reading TODO.md is allowed"               allow 'cat TODO.md'
bash_case "searching TODO.md is allowed"             allow 'grep TODO.md'
bash_case "a commit that mentions TODO.md is allowed" allow "git commit -m 'update TODO.md'"
bash_case "a redirect to another file is allowed"    allow 'echo x >> notes.txt'
bash_case "sed without -i is allowed"                allow "sed 's/a/b/' TODO.md"
bash_case "a staged restore is allowed"              allow 'git restore --staged TODO.md'
bash_case "the to-do tool is allowed"                allow "bash scripts/todo.sh add 'fix TODO.md'"
bash_case "a script that writes the file is allowed" allow 'python3 -c \"open(\\\"TODO.md\\\", \\\"w\\\")\"'
bash_case "a malformed command is allowed"           allow 'echo "unclosed'
bash_case "no command at all is allowed"             allow ''

# A line that cannot be read is judged all the same: the quote that never
# closes does not make the rule vanish.
bash_case "a write to TODO.md on a line that cannot be read is denied" deny 'echo x >> TODO.md && echo "it is done'

# A heredoc body is data, not commands: a commit message that reads like a
# write does not write, and a heredoc that writes the file does.
bash_case "a commit message that reads like a write is allowed" allow "git commit -F - <<'EOF'
rm TODO.md
EOF"
bash_case "a heredoc that writes TODO.md is denied" deny "cat > TODO.md <<'EOF'
something
EOF"

echo "rule 3: never commit to main"
mkdir -p "$WORK/repo" && git -C "$WORK/repo" init -q -b main . && git -C "$WORK/repo" -c user.email=t@t -c user.name=t commit -q --allow-empty -m init
git -C "$WORK/repo" checkout -q -b feature/x
# A second repository, on main: a commit that names it with -C is judged there.
mkdir -p "$WORK/main-repo" && git -C "$WORK/main-repo" init -q -b main . && git -C "$WORK/main-repo" -c user.email=t@t -c user.name=t commit -q --allow-empty -m init
# A third, with no commits yet: its first commit would land on main.
mkdir -p "$WORK/fresh" && git -C "$WORK/fresh" init -q -b main .

check "commit on a feature branch is allowed" allow guard-no-main-commit.sh '{"tool_name":"Bash","tool_input":{"command":"git commit -m wip"},"cwd":"'"$WORK/repo"'"}'
check "a command that is not a commit is allowed" allow guard-no-main-commit.sh '{"tool_name":"Bash","tool_input":{"command":"git status"},"cwd":"'"$WORK/repo"'"}'
check "commit on main is denied" deny guard-no-main-commit.sh '{"tool_name":"Bash","tool_input":{"command":"git commit -m wip"},"cwd":"'"$WORK/main-repo"'"}'
check "a commit that names a repository with -C is judged in that repository" deny guard-no-main-commit.sh '{"tool_name":"Bash","tool_input":{"command":"git -C '"$WORK/main-repo"' commit -m wip"},"cwd":"'"$WORK/repo"'"}'
check "a commit that names a feature branch is allowed" allow guard-no-main-commit.sh '{"tool_name":"Bash","tool_input":{"command":"git -C '"$WORK/repo"' commit -m wip"},"cwd":"'"$WORK/main-repo"'"}'
check "a commit that names a repository and an option is denied" deny guard-no-main-commit.sh '{"tool_name":"Bash","tool_input":{"command":"git -C '"$WORK/main-repo"' -c user.name=t commit -m wip"},"cwd":"'"$WORK/repo"'"}'
check "the first commit of a repository is judged on the branch it lands on" deny guard-no-main-commit.sh '{"tool_name":"Bash","tool_input":{"command":"git commit -m init"},"cwd":"'"$WORK/fresh"'"}'
check "a commit that follows another command is denied" deny guard-no-main-commit.sh '{"tool_name":"Bash","tool_input":{"command":"git add -A && git commit -m wip"},"cwd":"'"$WORK/main-repo"'"}'
check "a commit on the next line is denied" deny guard-no-main-commit.sh '{"tool_name":"Bash","tool_input":{"command":"git add -A\ngit commit -m wip"},"cwd":"'"$WORK/main-repo"'"}'
check "a search for the word commit is allowed" allow guard-no-main-commit.sh '{"tool_name":"Bash","tool_input":{"command":"git log --grep commit"},"cwd":"'"$WORK/main-repo"'"}'
check "a command that only mentions a commit is allowed" allow guard-no-main-commit.sh '{"tool_name":"Bash","tool_input":{"command":"echo git commit"},"cwd":"'"$WORK/main-repo"'"}'
check "a commit whose message mentions commit is allowed on a feature branch" allow guard-no-main-commit.sh '{"tool_name":"Bash","tool_input":{"command":"git commit -m \"please commit this\""},"cwd":"'"$WORK/repo"'"}'

# commit_case <label> <expect: deny|allow> <command> <cwd>
commit_case() {
  local label="$1" expect="$2" command="$3" cwd="$4"
  check "$label" "$expect" guard-no-main-commit.sh "$(json_bash "$command" "$cwd")"
}

# The message of a commit is data, not commands, and a line that cannot be
# read is judged all the same. A commit reached main through this hole once:
# the message held an apostrophe, the line could not be read, and the reader
# that could not read it found no commit in it.
commit_case "a commit whose message holds an apostrophe is denied" deny "git add -A && git commit -F - <<'EOF'
the command's body
EOF" "$WORK/main-repo"
commit_case "a commit with an unclosed quote is denied" deny 'git commit -m "it is a wip' "$WORK/main-repo"
commit_case "a message that only mentions a commit is allowed" allow "printf '%s' > notes.txt <<'EOF'
git commit is what this file talks about
EOF" "$WORK/main-repo"

echo "rule 4: typecheck and tests must pass before a turn ends"
mkdir -p "$WORK/failing/.pungitore"
printf '#!/usr/bin/env bash\necho "typecheck: ok"\nexit 1\n' > "$WORK/failing/.pungitore/verify.sh"
chmod +x "$WORK/failing/.pungitore/verify.sh"
git -C "$WORK/failing" init -q -b main . 2>/dev/null
git -C "$WORK/failing" add -A >/dev/null 2>&1
git -C "$WORK/failing" -c user.email=t@t -c user.name=t commit -q -m init >/dev/null 2>&1

touch "$WORK/failing/changed.txt"
out="$(printf '%s' '{"stop_hook_active":false,"cwd":"'"$WORK/failing"'"}' | env bash "$SCRIPT_DIR/guard-verify-before-end.sh" 2>&1)"
rc=$?
if [ "$rc" -eq 2 ]; then
  ok "failing verify blocks the turn (exit 2)"
else
  bad "failing verify blocks the turn" "rc=$rc out=${out:-<nothing>}"
fi

printf '#!/usr/bin/env bash\necho "typecheck: ok"\nexit 0\n' > "$WORK/failing/.pungitore/verify.sh"
chmod +x "$WORK/failing/.pungitore/verify.sh"
out="$(printf '%s' '{"stop_hook_active":false,"cwd":"'"$WORK/failing"'"}' | env bash "$SCRIPT_DIR/guard-verify-before-end.sh" 2>&1)"
rc=$?
if [ "$rc" -eq 0 ]; then
  ok "passing verify lets the turn end"
else
  bad "passing verify lets the turn end" "rc=$rc out=${out:-<nothing>}"
fi

out="$(printf '%s' '{"stop_hook_active":true,"cwd":"'"$WORK/failing"'"}' | env bash "$SCRIPT_DIR/guard-verify-before-end.sh" 2>&1)"
rc=$?
if [ "$rc" -eq 0 ]; then
  ok "already-blocked turn is not blocked again"
else
  bad "already-blocked turn is not blocked again" "rc=$rc"
fi

rm -f "$WORK/failing/changed.txt"
git -C "$WORK/failing" add -A >/dev/null 2>&1
git -C "$WORK/failing" -c user.email=t@t -c user.name=t commit -q -m clean >/dev/null 2>&1
printf '#!/usr/bin/env bash\nexit 1\n' > "$WORK/failing/.pungitore/verify.sh"
chmod +x "$WORK/failing/.pungitore/verify.sh"
git -C "$WORK/failing" add -A >/dev/null 2>&1
git -C "$WORK/failing" -c user.email=t@t -c user.name=t commit -q -m failing-verify >/dev/null 2>&1
out="$(printf '%s' '{"stop_hook_active":false,"cwd":"'"$WORK/failing"'"}' | env bash "$SCRIPT_DIR/guard-verify-before-end.sh" 2>&1)"
rc=$?
if [ "$rc" -eq 0 ]; then
  ok "clean tree is not verified"
else
  bad "clean tree is not verified" "rc=$rc out=${out:-<nothing>}"
fi

echo "the toggle"
check "toggle off lets the secret through" allow guard-no-secrets.sh '{"tool_name":"Write","tool_input":{"file_path":"/proj/.env"}}' CLAUDE_PLUGIN_OPTION_NOSECRETFILES=false
check "toggle on still denies"               deny  guard-no-secrets.sh '{"tool_name":"Write","tool_input":{"file_path":"/proj/.env"}}' CLAUDE_PLUGIN_OPTION_NOSECRETFILES=true
check "no toggle means the rule is on"       deny  guard-no-secrets.sh '{"tool_name":"Write","tool_input":{"file_path":"/proj/.env"}}'
check "toggle off lets TODO.md through"      allow guard-todo-md.sh '{"tool_name":"Write","tool_input":{"file_path":"/proj/TODO.md"}}' CLAUDE_PLUGIN_OPTION_TODOMDTHROUGHTOOL=false
check "toggle off lets the commit through"   allow guard-no-main-commit.sh '{"tool_name":"Bash","tool_input":{"command":"git commit -m wip"},"cwd":"'"$WORK/repo"'"}' CLAUDE_PLUGIN_OPTION_NOCOMMITTOMAIN=false

echo "the toggle is read from the settings file as well"
mkdir -p "$WORK/cfg"
cat > "$WORK/cfg/settings.json" <<'JSON'
{
  "pluginConfigs": {
    "pungitore-core@pungitore-workspace": {
      "options": {
        "verifyBeforeEnd": true,
        "noCommitToMain": false
      }
    }
  }
}
JSON
value="$(env CLAUDE_CONFIG_DIR="$WORK/cfg" bash "$SCRIPT_DIR/read-toggle.sh" noCommitToMain 2>/dev/null)"
if [ "$value" = "false" ]; then
  ok "a rule switched off in the settings reads as off"
else
  bad "a rule switched off in the settings reads as off" "got: ${value:-<nothing>}"
fi
value="$(env CLAUDE_CONFIG_DIR="$WORK/cfg" bash "$SCRIPT_DIR/read-toggle.sh" verifyBeforeEnd 2>/dev/null)"
if [ "$value" = "true" ]; then
  ok "a rule switched on in the settings reads as on"
else
  bad "a rule switched on in the settings reads as on" "got: ${value:-<nothing>}"
fi
value="$(env CLAUDE_CONFIG_DIR="$WORK/cfg" bash "$SCRIPT_DIR/read-toggle.sh" notAnOption 2>/dev/null)"
if [ "$value" = "true" ]; then
  ok "an option that is not in the settings reads as on"
else
  bad "an option that is not in the settings reads as on" "got: ${value:-<nothing>}"
fi

echo
echo "passed: $pass   failed: $fail"
[ "$fail" -eq 0 ]
