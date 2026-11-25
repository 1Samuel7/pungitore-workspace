---
description: Answer what to work on, across every project
context: fork
agent: pungitore-core:workspace-manager
background: false
allowed-tools: Bash, Read, Grep
---

Answer what can I work on, across every project.

The facts come from the script that prints them, one block per project, the
most recently touched first:

    "${CLAUDE_PLUGIN_ROOT}/scripts/projects.sh"

Run it, and answer from what it prints. Nothing else is the truth.

The to-do tool is at `"${CLAUDE_PLUGIN_ROOT}/scripts/todo.sh"`, and the seed
script — the one that gathers a project's commits and open issues — is at
`"${CLAUDE_PLUGIN_ROOT}/scripts/project-seed.sh"`.
