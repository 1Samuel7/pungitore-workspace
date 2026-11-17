# The Learning Loop captures automatically and promotes through a staging area

Lessons captured at session end are written to a Staging Area automatically and
Promoted into rules by a separate automatic step, rather than being written straight
into the rules or awaiting human approval. This keeps the loop 100% automatic while
bounding the blast radius of a bad inference. Hard Rules are never learned into
prose, because a rule that admits no exception belongs in a hook — the source
document attributes a memory-poisoning risk to systems that let an agent annotate
its own rules, and we reduce that risk rather than accepting it.

The Staging Area lives in `${CLAUDE_PLUGIN_DATA}`, not `${CLAUDE_PLUGIN_ROOT}`:
plugin data survives a plugin update, the install directory does not. Promotion may
write only to `~/.claude/rules/` (global) and `<project>/.claude/rules/`
(per-project) — never to the global `CLAUDE.md`, which we keep brief, and never to
Claude Code's native Auto Memory, which is a per-repository store of facts about
the user and the project rather than of rules.
