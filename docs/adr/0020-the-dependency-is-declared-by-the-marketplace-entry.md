# The dependency is declared by the marketplace entry

`pungitore-core` depends on `mattpocock-skills@claude-plugins-official`, and that
dependency is declared in the marketplace entry rather than in the plugin's own
`plugin.json`. This amends ADR-0002, which said the opposite.

The two forms are not the same thing. Both pull the dependency at install time, because
the root marketplace lists `claude-plugins-official` in
`allowCrossMarketplaceDependenciesOn` and that allowlist is what permits the pull
either way. They differ in when the dependency is *checked*. A dependency in
`plugin.json` is checked when the plugin loads: a plugin whose dependency is not
installed does not load at all, and the person is told the plugin is disabled. A
dependency in the marketplace entry is checked when the plugin is installed: the
dependency is installed alongside it, and nothing is checked afterwards.

The load-time check is what made the plugin impossible to test. `claude plugin eval`
runs a plugin from its source, inside a sandbox where only that plugin is loaded, and a
plugin that declares a dependency it cannot see there does not load: the case still
runs, the plugin's skills are absent, and every grader fails with no error in the
summary to explain why. The dependency was moved to the marketplace entry so that the
plugin under test loads and its cases can measure it.

What is given up is the guard. With the dependency declared by the entry, a person who
uninstalls `mattpocock-skills` keeps a `pungitore-core` whose Orientation Commands
name stages that are no longer there. That failure is loud — the commands do not
exist and the person finds out at once — where the load-time check would have left
them with a plugin that is simply switched off.
