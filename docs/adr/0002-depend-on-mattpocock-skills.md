# Depend on Matt Pocock's skills, don't vendor them

Our marketplace declares a dependency on `mattpocock-skills@claude-plugins-official`
and adds an Orientation layer on top, instead of copying those skills into this
repository. We use them heavily (21 invocations recorded) and they are actively
maintained; forking them would make us responsible for their drift and would
duplicate work the upstream already does.

Because the dependency crosses marketplaces, the root marketplace lists
`claude-plugins-official` in `allowCrossMarketplaceDependenciesOn`, and each plugin
declares the dependency in its own `plugin.json`. Declared in the marketplace entry
instead, the install is refused outright; declared in `plugin.json` without the
allowlist, the install completes without the dependency and the plugin then fails
to load.

Amended by ADR-0020: the dependency is declared in the marketplace entry, because a
dependency in the plugin's own manifest makes the plugin impossible to evaluate.
