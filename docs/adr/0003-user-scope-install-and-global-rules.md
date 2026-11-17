# Install at user scope; keep global rules in ~/.claude

The plugin is installed once at user scope so it is active in every project, and
workflow-wide rules live in `~/.claude/rules/`. The user asked for this tooling to
apply to *all* Claude Code environments; per-project installs would mean repeating
the setup across eleven repositories and would leave the global setup unused.
Repository-specific conventions stay in their repositories.

Claude Code's plugin manifest has no `rules` key, so a plugin cannot ship rules as
a component. An install command inside the plugin writes the global rule files into
`~/.claude/rules/`, and the Learning Loop writes the per-project ones into
`<project>/.claude/rules/`. Rules are guidance, not enforcement — anything that must
hold without exception is a hook instead (see ADR-0008).
