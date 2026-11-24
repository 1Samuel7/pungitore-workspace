# Deferred tools

Third-party tools considered and **not** adopted yet, per
[ADR-0004](./adr/0004-minimal-toolset-rest-deferred.md).

Each entry names what the tool would add, why we are not adopting it *yet*, and the
condition that would make us adopt it. A tool is adopted when its trigger fires, not
because it appeared in a list.

Provenance: the tool set and its descriptions come from *Mejores Prácticas en Claude
Code* (EPUB, November 2026). Their characterisations — savings figures, benchmark
results, security ratings — are that document's claims, attributed rather than
independently verified, per our epistemic policy.

## Candidates

### obra/superpowers — *defer*

14 skills structured as a 7-phase framework: brainstorming, automatic git-worktree
isolation, writing plans, subagent-driven development, TDD, systematic debugging.
Replaces single-branch linear execution with subagents in separate worktrees and
mandatory per-task review.

**Why not now:** it overlaps Matt Pocock's `tdd`, `grill-with-docs` and
`to-tickets`, and our own Core Workflow is where that lifecycle will live. Two
frameworks competing for the same trigger is worse than one.
**Adopt when:** per-task worktree isolation becomes a manual chore we skip.

### Official LSP plugins — *defer*

`typescript-lsp`, `pyright-lsp`, `gopls-lsp`, `rust-analyzer-lsp`, `swift-lsp` — a
language server runs after each edit, giving Claude diagnostics, go-to-definition and
call hierarchy without leaving the session.

**Why not now:** our stack spans TypeScript and Python across eleven repositories, and
one language server per project is a per-project decision, not a global one.
**Adopt when:** we pick a project and type errors cost a full edit-and-wait cycle in
it.

### Context7 — *defer*

Version-pinned library documentation and examples, to avoid hallucinating APIs from
older training data.

**Why not now:** most of our work is our own code; the benefit appears with
third-party APIs whose versions drift.
**Adopt when:** a diff contains an API call that does not exist in the installed
version.

### claude-security / `ultrareview` — *defer*

Threat-modelling agents and deep CLI review; the source document recommends
separating code generation from technical audit.

**Why not now:** our plugins are personal tooling, not production services — there is
little to attack yet.
**Adopt when:** the Learning Loop or the Herdr Bridge starts handling credentials or
anything that writes outside the user's home directory.

### ralph-harness / ralph-loop — *defer*

AFK loops: a clean `claude -p` invocation per cycle, reading `PROMPT.md` and
`PROGRESS.md` for hours, avoiding accumulated context rot in marathon sessions.

**Why not now:** our loop is single-session and user-guided; the EPUB's own guidance
is to reach for this with long ticket lists.
**Adopt when:** we have a backlog of more than ~10 mechanical, independent tickets.

### claude-mem — *never without hardening*

Five lifecycle hooks compressing observations into a local SQLite database, queried at
three progressive levels. The source document records a **HIGH** security rating from
a February 2026 community audit, with automatic secret redaction
(`CLAUDE_MEM_REDACT_ENABLED`) **off by default** and `<private>` labels manual.

**Why not now:** it duplicates our Learning Loop and carries a known secret-leakage
path.
**Adopt when:** never, unless secret redaction is explicitly enabled and the
audit is re-read.

### robinslange/learning-loop + episodic-memory — *superseded*

Semantic search over historical sessions with quality gates: verify citations before
saving, capture notes without interrupting, route learnings at session close, and
rewrite dependent notes when a belief turns out wrong.

**Why not now:** this is what our Learning Loop does; ours is simpler and ours is the
one that must also serve the Herdr panel.
**Adopt when:** semantic recall across months of sessions proves necessary and our
linear Staging Area cannot serve it.

### ohmyclaudecode — *defer*

A pack of 19 agents (Team, Autopilot, Ralph).

**Why not now:** the source document records its "30–50% token savings" claim as
coming from its own site with no independent validation, and warns that installing
full packs risks saturating startup.
**Adopt when:** never on current evidence.

### Everything Claude Code — *defer*

A compilation of rules, skills and hooks.

**Why not now:** a compilation rather than a design; it duplicates Matt Pocock's
skills and our own.
**Adopt when:** it provides one specific hook we lack and would otherwise write
ourselves.

### Container isolation for agent sessions (podman, docker) — *defer*

Running an agent session inside a container instead of inside a checkout: the
whole filesystem, not only the working directory, is out of reach.

**Why not now:** a checkout is what a git project needs — the work is the
repository, and a container adds a second thing to get wrong (images, mounts,
the container's own network) for a guarantee the checkout already gives on the
part that matters. The cost is real: a session in a container cannot reach the
host's Herdr runtime or the user's tools without them being mounted in.
**Adopt when:** a session needs to be isolated from the machine, not only from
the repository — running untrusted code, or a project whose dependencies have to
be kept out of the user's home.


Browser control from the shell, dumping YAML snapshots to `.playwright-cli/` so
Claude reads only the section it needs.

**Why not now:** we have two WebGL/3D frontends (MusicSense, NerdyPlanet) where this
would pay off, but neither is currently the focus.
**Adopt when:** UI verification becomes a repeated manual step in one of them.

### Playwright MCP — *reserve*

Long exploratory or self-healing browser sessions, keeping authentication and DOM
state between turns.

**Why not now:** the source document's own measurements put playwright-cli ahead on
everyday checks and Playwright MCP ahead on long sessions; we have neither workload
yet.
**Adopt when:** a browser flow needs to survive across many turns with a live DOM
view.

### Hermes Agent — the parts we did not copy — *defer*

Hermes Agent's learning loop is the model our Learning Loop follows: skills as
on-demand knowledge, a ≤60-character description as the only always-on part, and a
Curator that tracks usage, marks skills stale and archives the ones ignored for long
enough. Two of its mechanisms were left out.

**LLM consolidation.** The Curator can ask a model to merge overlapping skills into
umbrella skills. It rewrites a lesson into a different lesson, and the rewrite is
nobody's decision but the model's.
**Adopt when:** the learned library holds enough near-duplicates that reading the
index is what costs, not the entries in it — and the merge is written as a proposal
for a person to accept.

**Staged write approval.** Hermes can hold a new skill in a pending area until a
person approves it. Our promotion already has that shape: a candidate waits in the
Staging Area, and the promotion is a skill that a person invokes. The extra stage
would be a second wait for a decision already made once.
**Adopt when:** promotion ever runs without a person in the loop — automatically at
the end of a session, say.

## What we adopted

| Capability | Source |
|---|---|
| Guided development lifecycle (grill, spec, tickets, TDD, review, retro) | `mattpocock-skills@claude-plugins-official` |
| Orientation layer over the above | `core-workflow` (this repository) |
| Enforcement of Hard Rules | Claude Code hooks |
| Herdr visibility of to-dos, plans and agent status | `herdr-bridge` (this repository) |
| Automatic capture, staging and promotion of lessons | `learning-loop` (this repository) |
| Progressive disclosure for learned lessons, and a Curator that bounds them | Hermes Agent (adapted) |
