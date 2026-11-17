# Prove the install path first; dogfood the plugin from the first commit

The build order is: a skeleton with three plugin manifests and the dependency on
Matt Pocock's skills, then `pungitore-core`, then `pungitore-herdr`, then
`pungitore-learning`. The skeleton comes first because the private-marketplace install
is the step with the most unknowns — SSH clone of a private repository, user-scope
registration, cross-marketplace dependency resolution — and it can be proven with
almost no code.

From the first commit, this repository uses its own tools: Matt Pocock's skills, the
`GLOSSARY.md` and ADRs written while designing it, and its own `CLAUDE.md`. A plugin
whose workflow is not exercised by building it will not survive contact with a real
afternoon.
