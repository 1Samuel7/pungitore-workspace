---
description: Report what Herdr is running right now — sessions, agent status and the to-dos
allowed-tools: mcp__herdr__herdr_sessions, mcp__herdr__herdr_doc_get, Bash
effort: low
---

Report the live Herdr state. Call the `herdr_sessions` tool of the `herdr` MCP
server, and `herdr_doc_get` for the shared document named `pungitore`.

Report one line per session:

| Session | Status | Project | What it is doing |
|---|---|---|---|

Use the `status` word as it comes: `working`, `blocked`, `idle`, `done`. A session
that is `blocked` is waiting on the person, so say so first and name it.

Then report the open to-dos of the current repository, from `TODO.md`, and name
the one that comes first as the next action.

If the tools answer that Herdr is not running, say exactly that and stop. Do not
guess at the state.
