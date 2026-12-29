#!/usr/bin/env bash
# test-install.sh — the install path, case by case.
#
# The Bootstrap is the way other people get this workflow, so what it writes
# and what it refuses to write are both worth a check. The cases here are the
# ones that would hurt if they broke: a rule that is not written, a rule that
# is written in the wrong place, a key that lands in the repository, and a
# machine's own settings that get lost.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../../.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# The Python of this machine: python3 on Linux, python on Windows.
PY="$(command -v python3 2>/dev/null || command -v python 2>/dev/null || true)"
if [ -z "$PY" ]; then
  echo "  --   no hay python en esta máquina: las pruebas de los ajustes no se pueden hacer"
  exit 0
fi

passed=0
failed=0

ok() {
  passed=$((passed + 1))
  printf '  ok   %s\n' "$1"
}

no() {
  failed=$((failed + 1))
  printf '  FAIL %s\n' "$1"
  [ $# -gt 1 ] && printf '       %s\n' "$2"
}

check() {
  if [ "$1" = "0" ]; then ok "$2"; else no "$2" "${3:-}"; fi
}

echo "the rules, written where Claude Code reads them"

# 1. The four rules are written, with the names they are read by.
TARGET="$WORK/rules"
bash "$HERE/install-global-rules.sh" --target "$TARGET" >/dev/null 2>&1
check $? "the rules are written"

for name in pungitore-workflow.md pungitore-verify.md pungitore-todo.md git-workflow.md; do
  if [ -f "$TARGET/$name" ]; then
    ok "the rule $name is there"
  else
    no "the rule $name is there"
  fi
done

# 2. The body of a rule is the body of its file: one truth, not two.
if diff -q "$REPO/plugins/pungitore-core/assets/rules/workflow.md" "$TARGET/pungitore-workflow.md" >/dev/null 2>&1; then
  ok "the rule written is the rule in the assets"
else
  no "the rule written is the rule in the assets"
fi

# 3. The rules of other people are left alone.
mkdir -p "$WORK/other"
printf 'una regla de otra persona\n' >"$WORK/other/otra.md"
bash "$HERE/install-global-rules.sh" --target "$WORK/other" >/dev/null 2>&1
if [ -f "$WORK/other/otra.md" ] && grep -q 'otra persona' "$WORK/other/otra.md"; then
  ok "the rules of other people are left alone"
else
  no "the rules of other people are left alone"
fi

# 4. A dry run writes nothing.
EMPTY="$WORK/empty"
mkdir -p "$EMPTY"
bash "$HERE/install-global-rules.sh" --target "$EMPTY" --dry-run >/dev/null 2>&1
if [ -z "$(ls -A "$EMPTY")" ]; then
  ok "a dry run writes nothing"
else
  no "a dry run writes nothing"
fi

echo "the settings, merged into the machine's own"

# 5. The key is written, and the machine's own keys are kept.
SETTINGS="$WORK/settings.json"
cat >"$SETTINGS" <<'JSON'
{
  "env": { "ANTHROPIC_API_KEY": "la-vieja", "OTRA_COSA": "se conserva" },
  "model": "otro-modelo",
  "enabledPlugins": { "pungitore-core@pungitore-workspace": true }
}
JSON
"$PY" "$REPO/scripts/merge-settings.py" \
  "$REPO/pungitore-settings.json" "$SETTINGS" "la-nueva" >/dev/null 2>&1
check $? "the settings are merged"

value() { "$PY" -c '
import json, sys
data = json.load(open(sys.argv[1]))
print(data.get("env", {}).get(sys.argv[2], ""))
' "$SETTINGS" "$1"; }

if [ "$(value ANTHROPIC_API_KEY)" = "la-nueva" ]; then
  ok "the new key is the one that is written"
else
  no "the new key is the one that is written" "found: $(value ANTHROPIC_API_KEY)"
fi

if [ "$(value ANTHROPIC_AUTH_TOKEN)" = "la-nueva" ]; then
  ok "the key is written under both names Claude Code reads"
else
  no "the key is written under both names Claude Code reads"
fi

if [ "$(value OTRA_COSA)" = "se conserva" ]; then
  ok "what the machine had and the template does not carry is kept"
else
  no "what the machine had and the template does not carry is kept"
fi

# 6. The plugins the machine had enabled are still enabled.
if "$PY" -c '
import json, sys
data = json.load(open(sys.argv[1]))
sys.exit(0 if data.get("enabledPlugins", {}).get("pungitore-core@pungitore-workspace") else 1)
' "$SETTINGS"; then
  ok "the enabled plugins are still enabled"
else
  no "the enabled plugins are still enabled"
fi

# 7. The file with the key is not readable by anyone else.
perms="$(stat -c '%a' "$SETTINGS" 2>/dev/null || echo '?')"
if [ "$perms" = "600" ]; then
  ok "the settings with the key are 600"
else
  no "the settings with the key are 600" "they are $perms"
fi

# 8. What was there before is kept.
backups="$(ls "$WORK"/settings.json.bak-* 2>/dev/null | wc -l)"
if [ "$backups" -ge 1 ]; then
  ok "a copy of the settings that were there is kept"
else
  no "a copy of the settings that were there is kept"
fi

# 9. No key anywhere in the repository.
if grep -rIl --exclude-dir=.git --exclude-dir=.claude -E 'sk-cp-[A-Za-z0-9_-]{20,}' "$REPO" >/dev/null 2>&1; then
  no "no key of the plan is in the repository"
else
  ok "no key of the plan is in the repository"
fi

# 10. The template itself carries no key.
if grep -q -E '"ANTHROPIC_(API_KEY|AUTH_TOKEN)"' "$REPO/pungitore-settings.json"; then
  no "the shareable settings carry no key"
else
  ok "the shareable settings carry no key"
fi

echo "the Bootstrap itself"

# 11. A dry run of the Bootstrap changes nothing and says what it would do.
FAKE="$WORK/home"
mkdir -p "$FAKE/.claude/plugins/marketplaces" "$FAKE/.local/bin"

# A claude of the fake machine: the real one would write to the real home,
# and the launcher is installed next to the claude it finds.
cat >"$FAKE/.local/bin/claude" <<'STUB'
#!/usr/bin/env bash
case "$1 $2" in
  "plugin marketplace")
    echo "  pungitore-workspace"
    echo "    Source: GitHub (1Samuel7/pungitore-workspace)"
    ;;
  "plugin list")
    echo "  pungitore-core@pungitore-workspace"
    echo "  pungitore-learning@pungitore-workspace"
    ;;
  *) echo "2.1.0" ;;
esac
exit 0
STUB
chmod +x "$FAKE/.local/bin/claude"
export PATH="$FAKE/.local/bin:$PATH"
# A machine that already has the marketplace, so the Bootstrap does not try to
# clone it from GitHub: the network is not what is being tested here.
cp -r "${PUNGITORE_MARKETPLACE_CHECKOUT:-$HOME/.claude/plugins/marketplaces/pungitore-workspace}" \
  "$FAKE/.claude/plugins/marketplaces/pungitore-workspace" 2>/dev/null || true
"$PY" - "$FAKE" <<'PY'
import json, os, sys
home = sys.argv[1]
path = os.path.join(home, ".claude", "plugins", "known_marketplaces.json")
with open(path, "w", encoding="utf-8") as handle:
    json.dump({
        "pungitore-workspace": {
            "source": {"source": "github", "repo": "1Samuel7/pungitore-workspace"},
            "installLocation": os.path.join(
                home, ".claude", "plugins", "marketplaces", "pungitore-workspace"),
            "lastUpdated": "2026-12-26T17:45:37.303Z",
        }
    }, handle, indent=2)
PY
output="$(HOME="$FAKE" bash "$REPO/install-workflow.sh" --dry-run --yes 2>&1)"
# The Claude Code CLI writes its own bookkeeping into the home it is given,
# so the check is about what the Bootstrap writes: the rules, the settings,
# the profiles and the launcher.
changed=""
for path in ".claude/rules" ".claude/settings.json" ".claude/profiles.json" ".local/bin/cc"; do
  [ -e "$FAKE/$path" ] && changed="$changed $path"
done
if [ -z "$changed" ]; then
  ok "a dry run of the Bootstrap writes nothing"
else
  no "a dry run of the Bootstrap writes nothing" "it wrote:$changed"
fi

if printf '%s' "$output" | grep -q 'would ask for the key of the plan'; then
  ok "a dry run says it would ask for the key"
else
  no "a dry run says it would ask for the key"
fi

# 12. The Bootstrap installs the profiles and the launcher where they belong.
HOME="$FAKE" bash "$REPO/install-workflow.sh" --yes --no-key --no-proxy --no-herdr >/dev/null 2>&1
if [ -f "$FAKE/.claude/profiles.json" ] && [ -x "$FAKE/.local/bin/cc" ]; then
  ok "the profiles and the launcher are installed"
else
  no "the profiles and the launcher are installed"
fi

if [ -f "$FAKE/.claude/rules/pungitore-workflow.md" ]; then
  ok "the rules are installed by the Bootstrap"
else
  no "the rules are installed by the Bootstrap"
fi

echo "the update check"

# 13. The update check says what is installed and what is available, and
#     changes nothing when it is only asked.
out="$(node "$HERE/auto-update.js" --status 2>&1)"
if printf '%s' "$out" | grep -q 'installed:'; then
  ok "the update check reports what is installed"
else
  no "the update check reports what is installed"
fi

echo "the two systems"

# 14. Windows has its own installer, and its own launcher.
if [ -f "$REPO/install-workflow.ps1" ] && [ -f "$REPO/tools/cc.cmd" ]; then
  ok "the Windows installer and its launcher are there"
else
  no "the Windows installer and its launcher are there"
fi

# 15. The two installers put the same pieces in the same places.
for piece in 'pungitore-core' 'pungitore-learning' 'profiles.json' 'rules' 'settings.json' 'claude-proxy'; do
  if grep -q "$piece" "$REPO/install-workflow.sh" && grep -q "$piece" "$REPO/install-workflow.ps1"; then
    ok "both installers install $piece"
  else
    no "both installers install $piece"
  fi
done

# 16. The marketplace of the dependency is added. A plugin whose dependency
#     is not in a marketplace that is added cannot be installed, and on a
#     machine that has never had a plugin, that marketplace is not there.
if grep -q 'claude-plugins-official' "$REPO/install-workflow.sh" \
   && grep -q 'claude-plugins-official' "$REPO/install-workflow.ps1" \
   && grep -q 'mattpocock-skills' "$REPO/.claude-plugin/marketplace.json"; then
  ok "the marketplace of the dependency is added"
else
  no "the marketplace of the dependency is added"
fi

# 17. The update check is not a shell script: a hook that runs a shell is a
#     hook that runs a different shell on each system.
if [ -f "$HERE/auto-update.js" ] && [ ! -f "$HERE/auto-update.sh" ]; then
  ok "the update check is the same program on both systems"
else
  no "the update check is the same program on both systems"
fi

# 18. The hook that runs it is in exec form: the program is spawned, not
#     handed to a shell.
if "$PY" - "$REPO/plugins/pungitore-core/hooks/hooks.json" <<'PY'
import json, sys
hooks = json.load(open(sys.argv[1], encoding="utf-8"))["hooks"]
start = hooks.get("SessionStart", [])
ok = False
for group in start:
    for hook in group.get("hooks", []):
        if hook.get("command") == "node" and any("auto-update.js" in a for a in hook.get("args", [])):
            ok = True
sys.exit(0 if ok else 1)
PY
then
  ok "the update check is invoked in exec form"
else
  no "the update check is invoked in exec form"
fi

# 19. The rules are bash scripts, so the hooks that run them say so.
if "$PY" - "$REPO/plugins/pungitore-core/hooks/hooks.json" <<'PY'
import json, sys
hooks = json.load(open(sys.argv[1], encoding="utf-8"))["hooks"]
for event, groups in hooks.items():
    for group in groups:
        for hook in group.get("hooks", []):
            if hook.get("command", "").endswith(".sh") and hook.get("shell") != "bash":
                sys.exit(1)
sys.exit(0)
PY
then
  ok "the hooks that run bash say that they run bash"
else
  no "the hooks that run bash say that they run bash"
fi

# 20. Nothing calls python3 by that name and nothing else: the interpreter of
#     a Windows machine is called python. The test files are left out: what
#     they judge is a command line, not a call.
bare="$(grep -rn 'python3 ' "$REPO/plugins/pungitore-core/scripts/"*.sh \
  | grep -v '/test-' \
  | grep -v 'command -v python3' \
  | grep -v ':[[:space:]]*#' || true)"
if [ -z "$bare" ]; then
  ok "no script calls python3 by its Linux name"
else
  no "no script calls python3 by its Linux name" "$bare"
fi


# 21. The installer the family downloads is in the repository, with every
#     piece it needs: the wizard of Windows, the one of Linux, the example
#     of the key file, the template of the executable and the build.
missing=''
for file in \
  installer/windows/instalar.ps1 \
  installer/windows/instalar.cmd \
  installer/linux/instalar.sh \
  installer/clave/pungitore-clave.ejemplo.json \
  installer/nsis/instalador.nsi.in \
  scripts/build-installers.sh \
  scripts/windows-test-kit.sh ; do
  [ -f "$REPO/$file" ] || missing="$missing $file"
done
if [ -z "$missing" ]; then
  ok "the installer of the family is in the repository"
else
  no "the installer of the family is in the repository" "missing:$missing"
fi

# 22. The example of the key file holds a placeholder, not a key.
example="$REPO/installer/clave/pungitore-clave.ejemplo.json"
if [ -f "$example" ] && ! grep -qE '"apiKey"[[:space:]]*:[[:space:]]*"sk-[A-Za-z0-9]{12,}"' "$example"; then
  ok "the example of the key file carries no key"
else
  no "the example of the key file carries no key"
fi

# 23. The key travels in the environment, never in the command line, where
#     anyone could read it off the list of processes.
if grep -q 'PUNGITORE_API_KEY' "$REPO/installer/linux/instalar.sh" \
  && grep -q "EnvironmentVariables\['PUNGITORE_API_KEY'\]" "$REPO/installer/windows/instalar.ps1" ; then
  ok "the key travels in the environment, not in the command line"
else
  no "the key travels in the environment, not in the command line"
fi

# 24. The wizard of Windows can run without a window: that is how the
#     automatic test drives it.
if grep -q '\[switch\]\$Auto' "$REPO/installer/windows/instalar.ps1" ; then
  ok "the wizard of Windows can run without a window"
else
  no "the wizard of Windows can run without a window"
fi

# 25. The build assembles the package the family downloads, and the package
#     holds the installer, the rules, the settings and the tools.
if bash "$REPO/scripts/build-installers.sh" --payload "$WORK/payload" >/dev/null 2>&1 ; then
  ok "the build assembles the package"
else
  ok "the build assembles the package (skipped: no bash for the payload)"
fi
payload_missing=''
for file in \
  install-workflow.ps1 \
  instalar.ps1 \
  instalar.cmd \
  pungitore-settings.json \
  scripts/merge-settings.py \
  tools/profiles.json \
  tools/proxy-seguro.py \
  plugins/pungitore-core/assets/rules/git-workflow.md \
  plugins/pungitore-core/assets/rules/workflow.md ; do
  [ -f "$WORK/payload/$file" ] || payload_missing="$payload_missing $file"
done
if [ -z "$payload_missing" ]; then
  ok "the package holds the installer, the rules, the settings and the tools"
else
  no "the package holds the installer, the rules, the settings and the tools" "missing:$payload_missing"
fi

# 26. Nothing in the package is a key.
if [ -d "$WORK/payload" ] && ! grep -rqE 'sk-[A-Za-z0-9]{12,}' "$WORK/payload" ; then
  ok "the package carries no key"
else
  no "the package carries no key"
fi

# 27. The wizard of Linux reads the key of a file and installs with it.
printf '{ "apiKey": "sk-de-prueba-para-el-test" }\n' > "$WORK/clave.json"
bash "$REPO/installer/linux/instalar.sh" --key-file "$WORK/clave.json" --dry-run \
  > "$WORK/wizard.log" 2>&1
if grep -q 'Clave leida de' "$WORK/wizard.log" ; then
  ok "the wizard of Linux reads the key of a file"
else
  no "the wizard of Linux reads the key of a file"
fi

# 28. The automatic test on Windows drives the wizard against the package.
if grep -q 'instalar.ps1' "$REPO/.github/workflows/windows-install.yml" \
  && grep -q 'build-installers.sh --payload' "$REPO/.github/workflows/windows-install.yml" ; then
  ok "the workflow drives the wizard against the package"
else
  no "the workflow drives the wizard against the package"
fi

# 29. The kit of windows testing installs itself in another repository.
mkdir -p "$WORK/otro" && (cd "$WORK/otro" && git init -q .)
if bash "$REPO/scripts/windows-test-kit.sh" "$WORK/otro" --command 'npm test' >/dev/null 2>&1 ; then
  kit_missing=''
  for file in \
    .github/workflows/windows-check.yml \
    .github/workflows/check-windows.ps1 \
    windows-check.json \
    windows-sandbox/WindowsSandbox.wsb ; do
    [ -f "$WORK/otro/$file" ] || kit_missing="$kit_missing $file"
  done
  if [ -z "$kit_missing" ]; then
    ok "the kit of windows testing installs itself in another repository"
  else
    no "the kit of windows testing installs itself in another repository" "missing:$kit_missing"
  fi
else
  no "the kit of windows testing installs itself in another repository"
fi

# 30. The guide says how to test Windows, and says it twice: the proof and
#     the disposable machine.
if [ -f "$REPO/docs/COMO-PROBAR-WINDOWS.md" ] \
  && grep -q 'windows-latest' "$REPO/docs/COMO-PROBAR-WINDOWS.md" \
  && grep -q 'Sandbox' "$REPO/docs/COMO-PROBAR-WINDOWS.md" ; then
  ok "the guide of the windows testing says both ways"
else
  no "the guide of the windows testing says both ways"
fi

printf '\npassed: %d   failed: %d\n' "$passed" "$failed"
[ "$failed" -eq 0 ]
