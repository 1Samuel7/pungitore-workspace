---
description: Name the single next action in this repository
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

3. Load the `orientation` skill and apply it.

4. Report **only** the next action: one action, written as a command to run, with one
   sentence of why it is next.

No preamble. No summary of the state. No list of alternatives. If the state is
genuinely ambiguous, ask exactly one question instead.

One exception to "only the next action": if step 2 promoted something, close
with a single line about it — what was promoted and where it went, what was
dismissed, and any candidate that wants to be a hook rather than a rule.
