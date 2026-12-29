---
name: install-global-rules
description: Write the workflow rules into ~/.claude/rules/ so they apply in every project. Use when asked to install, set up, refresh or repair the global rules.
effort: low
allowed-tools: Bash, Read, Write
---

# Install the global rules

A plugin cannot ship rules — Claude Code's plugin manifest has no `rules` key — so
this skill writes them into `~/.claude/rules/`, where they apply to every project
on this machine.

The bodies live in the plugin, in `assets/rules/`. The skill does not carry a
second copy of them: it runs the script that copies them, so the text the
person reads and the text the machine writes can never drift apart.

Run it:

```bash
"${CLAUDE_PLUGIN_ROOT}/scripts/install-global-rules.sh"
```

The script writes four files, overwriting what is there:

| File | What it says |
|---|---|
| `~/.claude/rules/pungitore-workflow.md` | the lifecycle, and which command belongs to each stage |
| `~/.claude/rules/pungitore-verify.md` | what has to be verified before a turn ends |
| `~/.claude/rules/pungitore-todo.md` | that `TODO.md` is changed through the to-do tool |
| `~/.claude/rules/git-workflow.md` | when git may act on its own, and when it has to ask |

The rules of other people in that folder are left alone.

## Notes

- The script is safe to run again: it is how the rules are refreshed.
- Use `--dry-run` to see what it would write, and `--target DIR` to write them
  somewhere else.
- If a file was written, say so. If one could not be written, say which and why.
- Per-project rules belong in `<project>/.claude/rules/`. Those are written by
  the Learning Loop, not by this skill.
