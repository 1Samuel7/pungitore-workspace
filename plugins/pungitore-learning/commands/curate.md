---
description: Keep the learned library small — count what each learned skill was used for, mark the unused ones, and archive the ones that have been ignored for long enough
allowed-tools: Bash, Read
effort: low
---

1. Run:

   ```bash
   "${CLAUDE_PLUGIN_ROOT}/scripts/curate.js" run
   ```

2. Report what it printed, in this shape:

   **The library** — how many learned skills there are, and for each one how
   often it has been used and when it was last used.

   **What changed** — what went stale, what was archived, and what was left
   alone. An archived skill is moved, never deleted: it can be brought back.

If it says the last pass was recent, say that and stop — the pass runs on an
interval, not on every session, and there is nothing to do until then.

To see the library without changing it:

```bash
"${CLAUDE_PLUGIN_ROOT}/scripts/curate.js" list
```

To bring an archived skill back:

```bash
"${CLAUDE_PLUGIN_ROOT}/scripts/curate.js" restore <slug>
```
