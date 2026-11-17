---
description: Start a to-do as a running session in Herdr
allowed-tools: mcp__herdr__herdr_start, Bash
effort: low
---

Turn a to-do into a running session.

Ask for the to-do if it was not given, and ask which repository it belongs to
when the current directory is not obviously the one.

Then call the `herdr_start` tool of the `herdr` MCP server:

- `folder` — the repository the session should start in
- `task` — the to-do, in one sentence, as the agent's first message

Report the terminal address that comes back and the status of the new session.

If the tool answers that Herdr is not running, say exactly that and suggest
opening Herdr. Do not start the session another way.
