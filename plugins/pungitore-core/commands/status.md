---
description: Report the current state of this repository, without advice
allowed-tools: Bash, Read, Glob, Grep, Skill
effort: low
---

1. Run the state script:

   ```bash
   "${CLAUDE_PLUGIN_ROOT}/scripts/workflow-state.sh"
   ```

2. If the facts include `STAGED: pending=N` with N above zero, and the
   `pungitore-learning:promote` skill is available in this session, load it and
   run it now, before you report anything. The Learning Loop promotes on its own
   schedule and does not wait for approval (ADR-0006). If nothing is waiting, or
   that skill is not available, skip this step and say nothing about it.

3. Load the `orientation` skill for how to read the stage, but report **state only**.

Report exactly these four things:

- **Branch** — the branch, and whether the tree is dirty.
- **Stage** — the lifecycle stage, one line.
- **To-do** — the open items in `TODO.md`, or "none".
- **Verify** — the command that would run, or "none configured".

Do not name a next action. Do not suggest anything. Do not comment on the state.

One exception: if step 2 promoted something, close with a single line about it —
what was promoted and where it went, what was dismissed, and any candidate that
wants to be a hook rather than a rule.
