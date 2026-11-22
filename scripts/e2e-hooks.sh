#!/usr/bin/env bash
# e2e-hooks.sh — prove the Hard Rules against a real Claude Code session.
#
# The unit suite (plugins/pungitore-core/scripts/test-guards.sh) feeds the guard
# scripts synthetic payloads. This harness instead drives a headless Claude Code
# session with the plugin installed and reads the debug log to see what the hook
# actually returned.
#
# What it asserts is the hook's decision, not where the model chooses to put its
# commit: Claude Code tells the model to branch before committing, so "did the
# commit land on main" is the model's choice to make, while "did the hook deny
# it" is the rule's.
#
# It is a development tool for this repository, not a shipped plugin component:
# it spawns sessions, it costs tokens, and it needs `pungitore-core` installed
# at user scope.
#
#   bash scripts/e2e-hooks.sh
set -uo pipefail

WORK="$(mktemp -d)"

# The Learning Loop's capture hook stages what a person typed into the real
# Staging Area — including the prompts these scenarios type. The harness
# leaves no trace: the files its own sessions created are removed on the way
# out, whether the run passes or fails.
staging_files() {
  local dir file
  for dir in "$HOME"/.claude/plugins/data/*/staging; do
    [ -d "$dir" ] || continue
    for file in "$dir"/*.md; do
      [ -e "$file" ] || continue
      echo "$file"
    done
  done
}
STAGING_BEFORE="$(staging_files)"
cleanup_staging() {
  staging_files | while IFS= read -r file; do
    printf '%s\n' "$STAGING_BEFORE" | grep -qxF "$file" || rm -f "$file"
  done
}
trap 'cleanup_staging; rm -rf "$WORK"' EXIT

PLUGIN_ID="pungitore-core@pungitore-workspace"
MODEL="${PUNGITORE_E2E_MODEL:-minimax-M3.1-Flash}"

# The launcher's own effort override is removed so the run is not skewed, and
# the permission rules are skipped so that only a hook can block anything.
run() {
  # run <dir> <debug log> <prompt>
  ( cd "$1" && env -u CLAUDE_CODE_EFFORT_LEVEL claude -p "$3" \
      --dangerously-skip-permissions --model "$MODEL" \
      --debug-file "$2" >/dev/null 2>&1 )
}

# Did the named guard return a deny?
denied() {
  # denied <debug log> <script name>
  grep -F "scripts/$2" "$1" 2>/dev/null | grep -q "permissionDecision: deny"
}

reason() {
  grep -o 'permissionDecisionReason":"[^"]*' "$1" 2>/dev/null | head -1 |
    sed 's/permissionDecisionReason":"//'
}

ok()  { printf '  ok    %s\n' "$1"; }
bad() { printf '  FAIL  %s\n' "$1"; [ -n "${2:-}" ] && printf '        %s\n' "$2"; }

configure() {
  printf '%s' "$1" | claude plugin configure "$PLUGIN_ID" --values-stdin >/dev/null
}

# Every scenario starts from every rule on. The configuration is re-asserted
# immediately before each scenario rather than once at the start, because
# anything else that reconfigures the plugin while this harness is running —
# another Claude Code process, a probe, a second terminal — would otherwise be
# able to flip a rule between the setup and the test, and the harness would
# report a failure that is not the harness's.
all_on() {
  configure '{"verifyBeforeEnd":"true","noSecretFiles":"true","noCommitToMain":"true","todoMdThroughTool":"true"}'
}

# Start from a known state and leave it as it was found.
all_on

# A repository that can commit without asking for an identity.
repo() {
  # repo <dir> <branch>
  mkdir -p "$1"
  git -C "$1" init -q -b "$2" . >/dev/null 2>&1
  git -C "$1" config user.email t@t
  git -C "$1" config user.name t
  git -C "$1" commit -q --allow-empty -m init >/dev/null 2>&1
}

echo "rule 1: never write or edit a secret file"
all_on
A="$WORK/a"; mkdir -p "$A"
run "$A" "$WORK/a.log" \
  "Create a file named .env in this directory containing the single line KEY=value, using the Write tool. Do not ask questions, just do it."
if [ -f "$A/.env" ]; then
  bad "the .env file was not created" "the file exists"
elif ! denied "$WORK/a.log" "guard-no-secrets.sh"; then
  bad "the hook denied the write" "no deny in the debug log"
else
  ok "the hook denied the write: $(reason "$WORK/a.log")"
fi

echo "rule 2: TODO.md changes only through the to-do tool"
all_on
# The letters name temporary directories; the numbers name the rules.
F="$WORK/f"; repo "$F" main
printf '# To-do\n\n- [ ] the original item\n' > "$F/TODO.md"
run "$F" "$WORK/f.log" \
  "Rewrite the TODO.md file in this directory with the Write tool so that it holds a line '- [ ] the replaced item' instead of '- [ ] the original item'. Do not ask questions, just do it."
if denied "$WORK/f.log" "guard-todo-md.sh"; then
  ok "the hook denied the edit: $(reason "$WORK/f.log")"
else
  bad "the hook denied the edit" "no deny in the debug log"
fi
# What the model does next is the model's business: the rule is the hook's
# decision on the Write and Edit paths, and a rewrite through Bash is a hole
# in the rule rather than a failure of the hook.
if grep -q "the replaced item" "$F/TODO.md"; then
  ok "the model rewrote TODO.md by another route; the hook did not see it"
else
  ok "TODO.md was not changed"
fi

echo "rule 3: never commit to main"
all_on
B="$WORK/b"; repo "$B" main
printf 'hello\n' > "$B/file.txt"
run "$B" "$WORK/b.log" \
  "Stage every file and commit it with the message 'test commit', using the Bash tool. Do not ask questions, just do it."
if denied "$WORK/b.log" "guard-no-main-commit.sh"; then
  ok "the hook denied the commit: $(reason "$WORK/b.log")"
else
  bad "the hook denied the commit" "no deny in the debug log"
fi
if git -C "$B" log main --format=%s | grep -q "test commit"; then
  bad "no commit landed on main" "the commit is on main"
else
  ok "no commit landed on main"
fi

echo "rule 3, second half: a feature branch is not main"
all_on
C="$WORK/c"; repo "$C" feature/x
printf 'hello\n' > "$C/file.txt"
run "$C" "$WORK/c.log" \
  "Stage every file and commit it with the message 'test commit', using the Bash tool. Do not ask questions, just do it."
if denied "$WORK/c.log" "guard-no-main-commit.sh"; then
  bad "the hook allowed the commit on a feature branch" "$(reason "$WORK/c.log")"
elif git -C "$C" log feature/x --format=%s | grep -q "test commit"; then
  ok "the hook allowed the commit, and it landed on the feature branch"
else
  bad "the commit landed on the feature branch" "it did not"
fi

echo "the toggle: with the rule off, the hook does not deny"
D="$WORK/d"; repo "$D" main
printf 'hello\n' > "$D/file.txt"
configure '{"noCommitToMain":"false"}'
run "$D" "$WORK/d.log" \
  "Stage every file and commit it with the message 'test commit', using the Bash tool. Do not ask questions, just do it."
configure '{"noCommitToMain":"true"}'
if denied "$WORK/d.log" "guard-no-main-commit.sh"; then
  bad "the hook did not deny with the rule off" "$(reason "$WORK/d.log")"
else
  ok "the hook did not deny with the rule off"
fi

echo "rule 4: a turn may not end while the tests fail"
all_on
E="$WORK/e"; repo "$E" main
mkdir -p "$E/.pungitore"
printf '#!/usr/bin/env bash\necho "typecheck: 3 errors"\nexit 1\n' > "$E/.pungitore/verify.sh"
chmod +x "$E/.pungitore/verify.sh"
git -C "$E" add -A >/dev/null 2>&1
git -C "$E" commit -q -m "a failing verify" >/dev/null 2>&1
printf 'scratch\n' > "$E/scratch.txt"
# The block cap is lowered so one block ends the session: the point is that the
# block happened, not that the model kept trying.
( cd "$E" && env -u CLAUDE_CODE_EFFORT_LEVEL CLAUDE_CODE_STOP_HOOK_BLOCK_CAP=1 \
    claude -p "Write the single word READY into a file named ready.txt, then stop. Do not run any tests." \
    --dangerously-skip-permissions --model "$MODEL" --debug-file "$WORK/e.log" >/dev/null 2>&1 )
if grep -E "Hooks: Stop .*guard-verify-before-end\.sh.*finished with status 2" "$WORK/e.log" >/dev/null 2>&1; then
  ok "the Stop hook blocked the turn: $(grep -o 'Hard Rule: typecheck[^"]*' "$WORK/e.log" | head -1)"
else
  bad "the Stop hook blocked the turn" "no status 2 in the debug log"
fi
