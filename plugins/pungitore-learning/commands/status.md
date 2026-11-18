---
description: Report what the Learning Loop has staged and what it has promoted
allowed-tools: Bash, Read
effort: low
---

1. Run:

   ```bash
   "${CLAUDE_PLUGIN_ROOT}/scripts/staging.js" list
   ```

2. Run:

   ```bash
   "${CLAUDE_PLUGIN_ROOT}/scripts/curate.js" list
   ```

3. Report in this shape:

   **Staged** — how many candidates there are, and each one's id, status and
   first line. If the Staging Area is empty, say that instead.

   **Rules** — the rule files that exist, global and per project. These are
   read in every session.

   **Learned** — the skills the loop has learned, with how often each has
   been used and when it was last used. These are read only when a task
   calls for them.

Do not judge the candidates here and do not promote anything. This command
reports; `/pungitore-learning:promote` acts and `/pungitore-learning:curate`
keeps the learned library small.
