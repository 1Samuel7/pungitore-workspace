# Workflow

This machine works through one lifecycle:
grill → to-spec → to-tickets → tdd → code-review → retro → learn.

- `/pungitore-core:start` — where the work stands and what to do first.
- `/pungitore-core:next` — the single next action.
- `/pungitore-core:status` — the current state, without advice.
- `/pungitore-core:hard-rules` — which Hard Rules are on.

Use `/mattpocock-skills:grill-with-docs` when a decision should end up as ADRs
and glossary terms, `/mattpocock-skills:to-spec`, `/mattpocock-skills:to-tickets`,
`/mattpocock-skills:tdd`, `/mattpocock-skills:code-review` and
`/mattpocock-skills:retro` for the stages after it.

Decide before building. A decision that changes the design gets an ADR in
`docs/adr/`, numbered sequentially, one paragraph, in the past tense: what was
decided and why. A new term gets a line in `GLOSSARY.md`.
