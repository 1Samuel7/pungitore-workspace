---
name: workflow-guide
description: The development lifecycle this machine follows, and which skill belongs to each stage. Use when asked how to work here, what the workflow is, or which step comes next in the process.
effort: low
---

# The workflow

Work moves through seven stages. Each has one command, and the commands come from
the `mattpocock-skills` plugin that `pungitore-core` depends on.

| Stage | Command | What it produces |
|---|---|---|
| grill | `/mattpocock-skills:grilling` | a shared understanding, decided |
| to-spec | `/mattpocock-skills:to-spec` | a written specification |
| to-tickets | `/mattpocock-skills:to-tickets` | tickets, each small enough to finish |
| tdd | `/mattpocock-skills:tdd` | a failing test, then the code that passes it |
| code-review | `/mattpocock-skills:code-review` | findings, applied |
| retro | `/mattpocock-skills:retro` | what the work taught |
| learn | `/pungitore-learning:promote` | a rule that survives the session |

Use `/mattpocock-skills:grill-with-docs` instead of plain grilling when the design
should end up as ADRs and glossary terms — that is the case in this repository.

## The commands that sit above the stages

- `/pungitore-core:start` — orient: where the work stands, and what to do first.
- `/pungitore-core:next` — the single next action, and nothing else.
- `/pungitore-core:status` — the state without advice.
- `/pungitore-core:hard-rules` — which Hard Rules are on, and how to turn them off.
- `/pungitore-core:install-global-rules` — write the workflow rules into
  `~/.claude/rules/` so they apply in every project.

## Where the work is recorded

`TODO.md` in the repository root is canonical for outstanding work. It is changed
through the to-do tool, never by hand:

```bash
"${CLAUDE_PLUGIN_ROOT}/scripts/todo.sh" list
"${CLAUDE_PLUGIN_ROOT}/scripts/todo.sh" add "<what remains>"
"${CLAUDE_PLUGIN_ROOT}/scripts/todo.sh" done "<what is finished>"
```

Herdr's panel renders a mirror of it, so the to-dos travel with the repository and
survive Herdr being closed.

## Before a turn ends

Run the project's verify command — typecheck first, then tests. The Stop hook does
this for you and keeps the turn alive while it fails, but it only discovers the
command through `.pungitore/verify.sh`, `package.json`, `Makefile`, `justfile`,
`pytest`, `cargo` or `go`. To use your own, put it in `.pungitore/verify.sh` at the
repository root.
