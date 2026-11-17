---
description: Report the current state of this repository, without advice
allowed-tools: Bash, Read, Glob, Grep
effort: low
---

1. Run the state script:

   ```bash
   "${CLAUDE_PLUGIN_ROOT}/scripts/workflow-state.sh"
   ```

2. Load the `orientation` skill for how to read the stage, but report **state only**.

Report exactly these four things:

- **Branch** — the branch, and whether the tree is dirty.
- **Stage** — the lifecycle stage, one line.
- **To-do** — the open items in `TODO.md`, or "none".
- **Verify** — the command that would run, or "none configured".

Do not name a next action. Do not suggest anything. Do not comment on the state.
