---
name: update
description: Update the installed workflow to the latest version of the repository.
effort: low
allowed-tools: Bash
---

# Update the workflow

The workflow updates itself when a session opens. This command does it now,
without waiting for one.

Run it:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/auto-update.js" --force
```

It prints what it did, and nothing at all when there was nothing to update.

To see what is installed and what the repository offers, without changing
anything:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/auto-update.js" --status
```

An update takes effect fully after Claude Code restarts. Say so when there was
one.
