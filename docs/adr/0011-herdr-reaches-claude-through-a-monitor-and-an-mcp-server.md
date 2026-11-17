# Herdr reaches Claude through a monitor and an MCP server

Herdr's live event feed is consumed by an `experimental.monitors` process whose stdout
reaches Claude as notifications, so Herdr's agent status — `working`, `blocked`,
`idle`, `done`, emitted by Claude Code's own TUI over OSC 7501 — surfaces without
Claude asking for it. On-demand reads and actions go through an MCP server that wraps
Herdr's JSON-RPC core.

Herdr has no HTTP API and no MCP server of its own, so a translation layer has to be
built either way. Putting it behind MCP rather than behind shell commands makes the
tools discoverable, typed and usable by any Claude Code client; putting the push feed
in a monitor keeps it where a push feed belongs. The MCP server must degrade quietly
when Herdr is not running, since the plugin is installed at user scope and will be
loaded on machines where Herdr does not exist.
