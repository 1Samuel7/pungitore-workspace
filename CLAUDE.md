# CLAUDE.md — pungitore-workspace

This repository is a Claude Code plugin marketplace and the Herdr setup it
installs. It publishes three plugins — `pungitore-core`, `pungitore-herdr` and
`pungitore-learning` — and the setup lives inside `pungitore-herdr`, under
`mods/` and `workspace/`.

Read `README.md` for the design and `GLOSSARY.md` for the vocabulary before changing
anything here.

## Four rules that do not break

1. **A decision that changes the design gets an ADR.** One paragraph in
   `docs/adr/`, numbered sequentially, in the past tense: what was decided and why.
   Not a spec — the reason is the content.
2. **A new term gets a line in `GLOSSARY.md`.** Define what it *is*, list the words
   to avoid under `_Avoid_`, and keep it free of implementation detail. A term
   specific to this project belongs; a general programming concept does not.
3. **A rule that admits no exception is a hook, never prose.** If a constraint must
   hold every time, it belongs in `plugins/*/hooks/hooks.json`, not in a `CLAUDE.md`,
   a skill or a rule file.
4. **The third-party toolset stays minimal.** Anything new must earn its place, and
   anything deliberately left out goes into `docs/deferred-tools.md` with the
   condition that would change the answer.

## Working here

- Verify every manifest change with `claude plugin validate .` and
  `claude plugin validate plugins/<name>/`.
- **Bump the plugin `version` before pushing a change you want installed.** The
  install cache is keyed by version — `~/.claude/plugins/cache/pungitore-workspace/<plugin>/<version>/`
  — so `claude plugin update` reports "already at the latest version" and never
  re-fetches when the version is unchanged.
- After pushing, refresh with `claude plugin marketplace update pungitore-workspace` then
  `claude plugin update <plugin>`. **A restart is required for the change to apply.**
- `claude plugin details <plugin>` reports the component inventory and the projected
  token cost. Keep it low: a plugin that costs tokens before it is used has not
  earned its place.
- That inventory counts skills and hooks but not agents: a plugin that ships
  `agents/` still reports `Agents (0)`. The agent is loaded all the same — the debug
  log names the file it read — so the count is not evidence that anything is missing.
- Test behaviour with `claude plugin eval plugins/<name>`; the suites live in
  `evals/`.
- **A change to a mod is checked with Herdr's own check before it is committed.**
  `herdr-app check plugins/pungitore-herdr/mods/<name>` has to pass, and the mod's
  `RECIPE.md` has to say what the mod now does — the recipe is the contract another
  agent builds the mod from.

## Installing it on someone else's machine

- `install-workflow.sh` is the way in: one command, and it asks only for the
  key of the plan. It installs the plugins, the rules, the profiles, the
  settings and the proxy. `install-workflow.ps1` is the same thing for
  Windows, and `INSTALAR.md` is the guide, in Spanish, with a section for
  each system.
- **The family does not use a terminal.** `installer/` holds the wizard that
  guides the install: a window that asks for the key — the file that travels
  on the pendrive — and shows the steps while they happen. The wizard calls
  the Bootstrap, it does not install anything itself.
- `scripts/build-installers.sh` builds what the family downloads: a Windows
  executable (NSIS), a zip for the machines where the antivirus says no, and
  a Linux archive. The tag `v*` publishes them in the release; the file
  names carry no version so the link `releases/latest/download/...` keeps
  working. The key is asked for at install time and is in no package.
- **Testing Windows in another repository** is `scripts/windows-test-kit.sh`:
  it leaves a workflow, a checker and a disposable Windows in that
  repository. The guide is `docs/COMO-PROBAR-WINDOWS.md`.
- **The Windows path is checked by a workflow, not by reading the script.**
  `.github/workflows/windows-install.yml` runs the real installer on a real
  Windows on every push, and `.github/workflows/check-windows.ps1` says what
  the machine ended up with. A change to the Windows installer that breaks
  it shows up there before it shows up on a family member's machine
  (ADR-0052).
- **A machine without Git Bash has no rules.** The four Hard Rules are bash
  scripts, so Windows needs Git for Windows (ADR-0051). The pieces that run
  inside a session are written to cross the gap: the Update Check is a Node
  script, not a shell script.
- **No secret enters this repository.** It is public. The key is asked for at
  install time and written into `~/.claude/settings.json` with permissions 600;
  `pungitore-settings.json` holds the shareable half with the placeholder
  where the secret would be.
- The bodies of the global rules live in `plugins/pungitore-core/assets/rules/`
  and are copied by `plugins/pungitore-core/scripts/install-global-rules.sh`.
  The skill and the script read the same files: do not write them twice.
- The workflow updates itself when a session opens
  (`plugins/pungitore-core/scripts/auto-update.js`). A change that is not
  pushed to `main` never reaches anyone else, and a change that is pushed
  without a version bump is never picked up.
- When a person asks to install this repository from inside Claude Code, the
  `/install` command in `.claude/commands/install.md` is the way: it runs the
  same script.

## Writing a plugin

- Component paths in `plugin.json` are relative to the plugin root, start with `./`,
  and must stay inside it.
- `${CLAUDE_PLUGIN_ROOT}` is the install directory and changes on every update —
  never store state there. `${CLAUDE_PLUGIN_DATA}` survives updates.
- `${CLAUDE_PLUGIN_ROOT}` is **not** available to Bash tool commands. Use it in hook
  commands, MCP server arguments and skill bodies.
- A plugin cannot ship rules. Rules go in `~/.claude/rules/` or
  `<project>/.claude/rules/`, written by a command.
- Hook output reaches the model in three ways: plain stdout on `UserPromptSubmit`,
  `UserPromptExpansion`, `SessionStart` and `PostModelSwitch`; structured
  `hookSpecificOutput.additionalContext` on any event that supports it, including
  `PreToolUse`, `PostToolUse` and `Stop`; and stderr whenever the hook exits 2 on a
  blocking event, where the stderr becomes the reason Claude is given. Anywhere else,
  stdout and stderr go to the user or the debug log.
- Every skill, command and agent declares its own `effort:`. The provider defaults
  to `max` when the field is omitted, so an undeclared component is the expensive
  one. Nothing may set `CLAUDE_CODE_EFFORT_LEVEL` in an environment layer: it
  outranks both the `--effort` flag and the frontmatter (ADR-0009).

## Before you finish

Run the project's verify command, then say what you actually verified. If something
was skipped, say that too.
