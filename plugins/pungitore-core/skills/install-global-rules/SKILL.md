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

Write exactly three files, overwriting what is there. Tell the user which files you
wrote and nothing else.

## `~/.claude/rules/pungitore-workflow.md`

```markdown
# Workflow

This machine works through one lifecycle:
grill → to-spec → to-tickets → tdd → code-review → retro → learn.

- `/pungitore-core:start` — where the work stands and what to do first.
- `/pungitore-core:next` — the single next action.
- `/pungitore-core:status` — the current state, without advice.
- `/pungitore-core:hard-rules` — which Hard Rules are on.

Use `/mattpocock-skills:grill-with-docs` when a decision should end up as ADRs
and glossary terms, `/mattpocock-skills:to-spec`, `/mattpocock-skills:to-tickets`,
`/mattpocock-skills:tdd`, `/mattpocock-skills:code-review` and
`/mattpocock-skills:retro` for the stages after it.

Decide before building. A decision that changes the design gets an ADR in
`docs/adr/`, numbered sequentially, one paragraph, in the past tense: what was
decided and why. A new term gets a line in `GLOSSARY.md`.
```

## `~/.claude/rules/pungitore-verify.md`

```markdown
# Verify before reporting done

Before ending a turn that changed code, run the project's verify command —
typecheck first, then tests — and report the result.

The project's own command is discovered from `.pungitore/verify.sh`, then
`package.json`, `Makefile`, `justfile`, `pytest`, `cargo`, `go`. To name your own,
put it in `.pungitore/verify.sh` at the repository root.

If verification fails, fix it before saying the work is done. If it fails for a
reason unrelated to your change, say so plainly and say what you ran instead.
```

## `~/.claude/rules/pungitore-todo.md`

```markdown
# To-dos

`TODO.md` in the repository root is the source of truth for outstanding work.

Change it through the to-do tool, never by hand — a direct edit is blocked by a
Hard Rule:

    "${CLAUDE_PLUGIN_ROOT}/scripts/todo.sh" add "<what remains>"
    "${CLAUDE_PLUGIN_ROOT}/scripts/todo.sh" done "<what is finished>"
    "${CLAUDE_PLUGIN_ROOT}/scripts/todo.sh" list

Herdr's panel renders a mirror of it. The to-dos travel with the repository and
survive Herdr being closed.
```

## Notes

- Create `~/.claude/rules/` if it does not exist.
- These files are safe to overwrite: they are generated from this skill, and
  re-running the skill is how to refresh them.
- Per-project rules belong in `<project>/.claude/rules/`. Those are written by the
  Learning Loop, not by this skill.
- If a file was written, say so. If one could not be written, say which and why.
