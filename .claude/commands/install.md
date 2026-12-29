---
name: install
description: Install and configure this repository's workflow on this machine.
allowed-tools: Bash, Read, Write, Edit
---

# Install the workflow

The person has opened this repository and asked for the workflow to be
installed. The installer does the whole job:

```bash
./install-workflow.sh
```

On Windows, in PowerShell, it is the same installer written for that system:

```powershell
powershell -ExecutionPolicy Bypass -File .\install-workflow.ps1
```

It installs the plugins, the global rules, the model profiles, the settings
and the local proxy. It asks for the key of the plan and nothing else, and it
never writes the key into this repository.

Before running it, read what the installer will do, so you can answer the
person's questions afterwards. The script says what it does at every step, and
it keeps a copy of what was there before it changed anything.

If the person would rather see it first, run it with `--dry-run` and then
without it.

If they ask about the Herdr half: it is only installed when Herdr is on the
machine. Say so rather than forcing it.

When it finishes, tell the person:

- that it is installed, and where the pieces went;
- that `/pungitore-core:start` is where a session begins;
- that the workflow updates itself when a session opens;
- that a restart of Claude Code makes the update complete.
