# Per-component effort; remove the global override

We remove `CLAUDE_CODE_EFFORT_LEVEL` from `~/.claude/settings.json` so that each
skill, command and agent declares its own `effort`. The environment variable sits at
the top of the resolution order and was overriding every per-component value, which
left the whole routing model inert on this machine.

This matters more than usual here. The provider is a single MiniMax model rather than
a tier of Claude models, so there is no model routing available and `effort` is the
only compute lever we have. The source document's guidance — mechanical work at `low`,
design and audit at `high` or `xhigh` — applies verbatim once the override is gone.

The question this record originally left open — whether a custom, non-Claude model
honours a per-component `effort` at all — is answered: **it does**, and the override
had to go for it to take effect. Three findings, verified on 2026-11-17 by pointing
`ANTHROPIC_BASE_URL` at a logging reverse proxy and reading the request bodies:

- Claude Code transmits the level as `output_config: {"effort": "..."}`. There is no
  top-level `effort` field, and the provider silently ignores fields it does not know,
  so any probe that sends `effort` at the top level measures nothing.
- MiniMax documents `output_config.effort` as fully supported for
  `MiniMax-M3.1-Flash`, with the values `low`, `medium`, `high`, `xhigh` and `max`.
  Empirically the ladder holds: median thinking tokens ran 67 at `low`, 95 at `high`,
  and 109 when the field was omitted.
- A plugin command's `effort:` frontmatter reaches the wire as intended: the installed
  `pungitore-core:status` command, declared `effort: low`, arrived as
  `output_config.effort: "low"`.

Two consequences follow, and both are design constraints rather than advice. Because
the provider **defaults to `max` when the field is omitted**, a component that
declares no effort is the expensive one, so every skill, command and agent states its
own. And because `CLAUDE_CODE_EFFORT_LEVEL` outranks both the `--effort` flag and the
frontmatter, no environment layer may reintroduce it: the `cctx` launcher writes one
into an inline `--settings` layer, so `cctx <profile> effort <level>` is the way to
undo this decision, and `cctx` is therefore called without an effort level.

Removing the line from `settings.json` was necessary but not sufficient. A Claude Code
process that started while the line was still present keeps the variable in its own
environment and hands it to every tool it spawns, so the override outlives the edit
and clears only at the next restart.
