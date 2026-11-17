---
description: Orient in this repository — where the work stands and what to do first
allowed-tools: Bash, Read, Glob, Grep
effort: low
---

You are orienting in a repository that follows the pungitore workflow.

1. Run the state script:

   ```bash
   "${CLAUDE_PLUGIN_ROOT}/scripts/workflow-state.sh"
   ```

2. Load the `orientation` skill and use it to turn those facts into a Workflow State
   and one next action.

3. Report in exactly this shape:

   **Where you are** — one line: the lifecycle stage, and the evidence for it.

   **The facts** — at most four lines: the branch and whether the tree is dirty, the
   open to-dos (the count, and the first few), and anything the state script could
   not find.

   **Next** — one action, written as a command to run.

Nothing else. Do not restate the lifecycle, do not offer a menu of stages, and do
not ask what to work on unless the state is genuinely ambiguous — if it is, ask
exactly one question.
