---
description: Name the single next action in this repository
allowed-tools: Bash, Read, Glob, Grep
effort: low
---

1. Run the state script:

   ```bash
   "${CLAUDE_PLUGIN_ROOT}/scripts/workflow-state.sh"
   ```

2. Load the `orientation` skill and apply it.

3. Report **only** the next action: one action, written as a command to run, with one
   sentence of why it is next.

No preamble. No summary of the state. No list of alternatives. If the state is
genuinely ambiguous, ask exactly one question instead.
