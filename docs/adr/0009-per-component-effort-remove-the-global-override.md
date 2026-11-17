# Per-component effort; remove the global override

We remove `CLAUDE_CODE_EFFORT_LEVEL` from `~/.claude/settings.json` so that each
skill, command and agent declares its own `effort`. The environment variable sits at
the top of the resolution order and was overriding every per-component value, which
left the whole routing model inert on this machine.

This matters more than usual here. The provider is a single MiniMax model rather than
a tier of Claude models, so there is no model routing available and `effort` is the
only compute lever we have. The source document's guidance — mechanical work at `low`,
design and audit at `high` or `xhigh` — applies verbatim once the override is gone.

Open question: whether a custom, non-Claude model honours a per-component `effort` at
all. The documentation describes effort as model-dependent and does not enumerate
custom models, so we verify this before relying on it, and fall back to a global
default if it turns out not to work.
