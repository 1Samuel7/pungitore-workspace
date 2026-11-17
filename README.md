# pungitore

A personal Claude Code plugin marketplace. It installs a guided development workflow —
skills, rules, hooks and an automatic learning loop — across every Claude Code
environment, with Herdr as the visible surface for to-dos, plans and agent status.

Designed on 2026-11-16 by grilling through *Mejores Prácticas en Claude Code*
(November 2026). Every decision below traces to an ADR.

---

## The shape

One private GitHub repository is one marketplace. It publishes three plugins:

| Plugin | Job |
|---|---|
| `pungitore-core` | The guided development lifecycle: orientation, workflow state, global rules, the Hard Rules |
| `pungitore-herdr` | The bridge to Herdr: an MCP server, a live monitor, and the panel mod |
| `pungitore-learning` | The Learning Loop: capture, staging, promotion |

They are one **Plugin Set** because they are installed together at user scope, but
three plugins because the Learning Loop is the riskiest component and should be
switchable off without losing the rest.

Matt Pocock's skills are a **dependency**, not a fork: `pungitore-core` declares
`mattpocock-skills@claude-plugins-official` and adds an orientation layer on top.

## Where it lives

```
PungitorePlugin/                      # this repository — the marketplace
├── .claude-plugin/
│   └── marketplace.json              # name: pungitore
│                                     # allowCrossMarketplaceDependenciesOn: [claude-plugins-official]
├── plugins/
│   ├── pungitore-core/
│   │   ├── .claude-plugin/plugin.json
│   │   ├── commands/                 # start.md, next.md, status.md, hard-rules.md
│   │   ├── skills/                   # orientation, workflow-guide, install-global-rules
│   │   ├── agents/                   # reviewer
│   │   ├── hooks/hooks.json          # the four Hard Rules
│   │   └── scripts/                  # one script per rule, plus the tools
│   │       ├── guard-*.sh            # the four Hard Rules
│   │       ├── todo.sh               # the to-do tool
│   │       ├── verify.sh             # the Verify Command
│   │       ├── workflow-state.sh     # the facts behind the Workflow State
│   │       └── test-guards.sh        # 25 cases against the rules
│   ├── pungitore-herdr/
│   │   ├── .claude-plugin/plugin.json
│   │   ├── .mcp.json                 # the Herdr MCP server
│   │   ├── server/index.js           # zero-dependency MCP over stdio, wraps `hc connect`
│   │   ├── monitors/monitors.json    # experimental.monitors — `hc events`
│   │   ├── commands/                 # panel.md, todo.md
│   │   └── mod/                      # the Herdr mod source (deployed to ~/.config/herdr-app/mods/)
│   └── pungitore-learning/
│       ├── .claude-plugin/plugin.json
│       ├── commands/promote.md
│       ├── skills/                   # reflect, promote
│       ├── hooks/hooks.json          # SessionEnd capture
│       └── scripts/                  # capture.js, promote.js
├── docs/
│   ├── adr/                          # 12 decision records
│   └── deferred-tools.md             # what we chose not to install, and why
├── evals/                            # claude plugin eval suites
├── CLAUDE.md                         # how to work in this repository
├── GLOSSARY.md
└── README.md
```

**Status: Phase 2 complete.** The marketplace manifest, the three plugin manifests and
the dependency on Matt Pocock's skills exist and install. `pungitore-core` now carries
the four Orientation Commands, the to-do tool, the Verify Command, the global-rules
installer and the four Hard Rules as working hooks — all four proven against a live
session, not just against a test. `pungitore-herdr` and `pungitore-learning` still hold
their stub `status` commands; the rest of their tree is the target for Phases 3–4.

## The Orientation Commands

`/pungitore-core:start` · `/next` · `/status` · `/hard-rules`

They derive the **Workflow State** — where you are in the lifecycle — from the
repository's git state, its plan documents, its `TODO.md`, and Herdr's view of running
sessions, then name the single next action. The lifecycle is Matt Pocock's:

```
grill → to-spec → to-tickets → tdd → code-review → retro → learn
```

Work items live as GitHub Issues in this private repository; each project mirrors them
into its own `TODO.md`, and Herdr's panel renders a mirror of that.

State is never injected into a session automatically. You ask, or you look at the panel.

What the commands read is a script, not a guess: `workflow-state.sh` prints the facts —
branch, uncommitted changes, to-do counts, ADR count, test files, the Verify Command,
open GitHub issues — and the `orientation` skill turns those facts into the next
action. A command never states a fact the script did not show.

The **to-do tool** (`scripts/todo.sh`) is the only sanctioned way to change `TODO.md`,
and the **Verify Command** is discovered per project, in this order: a
`.pungitore/verify.sh` the project provides, then `package.json`, `Makefile`,
`justfile`, `pyproject.toml`, `Cargo.toml`, `go.mod`. A project with none of them is
not a failing project.

## The Hard Rules

Four constraints that admit no exception. They are enforced by hook processes, never by
prose, and each is toggled independently:

| Rule | Mechanism |
|---|---|
| A turn may not end until typecheck and tests pass | `Stop` hook, exit 2 |
| Never write or edit `.env` or secret files | `PreToolUse` `permissionDecision: deny` |
| Never commit to `main` | `PreToolUse` on `Bash(git commit)` |
| `TODO.md` changes only through the to-do tool | `PreToolUse` on `Write`/`Edit` of `TODO.md` |

Toggle with `claude plugin configure pungitore-core@pungitore`; inspect with
`/pungitore-core:hard-rules`. A rule that blocks legitimate work is worse than no rule.

The toggle reaches the hook through the `CLAUDE_PLUGIN_OPTION_<KEY>` variable Claude
Code exports to every hook process, with the stored configuration in `settings.json` as
the fallback. The obvious mechanism — a `${user_config.*}` placeholder in the hook's
arguments — was tried and abandoned: when the value is unset Claude Code drops the
whole hook without a word (ADR-0008).

## The Learning Loop

```
session ends ──▶ capture (script, no model) ──▶ Staging Area ──▶ promotion (skill) ──▶ rules
```

Capture is a deterministic `SessionEnd` hook that reads the transcript. Promotion runs
as a skill when you next invoke an Orientation Command. The Staging Area lives in
`${CLAUDE_PLUGIN_DATA}`, which survives plugin updates; `${CLAUDE_PLUGIN_ROOT}` does
not.

Promotion may write only to `~/.claude/rules/` and `<project>/.claude/rules/`. Never
to the global `CLAUDE.md`, which stays brief. Never to Claude Code's native Auto
Memory, which holds facts about you and the project rather than rules.

Hard Rules are never learned. A rule that admits no exception belongs in a hook.

## The Herdr Bridge

Herdr has no HTTP API and no MCP server of its own, so we build the translation layer:

- **MCP server** — wraps Herdr's JSON-RPC core (`hc connect`) and exposes tools for
  listing terminals, reading agent status, creating a tab whose first message is a
  to-do, and reading and writing the shared document. Degrades quietly when Herdr is
  not running.
- **Monitor** — an `experimental.monitors` process subscribes to `hc events`; its stdout
  reaches Claude as notifications, so Herdr's agent status (`working`, `blocked`,
  `idle`, `done`) appears live.
- **Herdr mod** — renders the panel: to-dos mirrored from each repository's `TODO.md`,
  the current workflow state, and the next action. The mod is the only thing that
  writes to Herdr's shared state; the running app wins any direct file write.

`herdr-app do tab.new --argv '["claude"]' --task "<text>" --folder <dir>` is the
primitive that turns a to-do into a running session.

## Token economics on this machine

Three facts shape everything: the provider is **one MiniMax model**, not a tier of
Claude models; the context window is **216K**, not 1M; and the provider **honours
`output_config.effort`**, which is the field Claude Code actually sends on the wire.

So there is no model routing — `effort` is the only compute lever. Mechanical skills
run at `low`; design and review at `high`.

The catch is the default: when the field is omitted the provider uses **`max`**, its
most expensive setting. A component that declares no effort is therefore the expensive
one, so every skill, command and agent states its own. Measured on a fixed task, the
median thinking tokens ran 67 at `low`, 95 at `high` and 109 when the field was
omitted.

## Build order

1. **Skeleton** — three manifests, the Matt Pocock dependency, and a successful
   private-marketplace install at user scope. The install path has the most unknowns
   and needs almost no code to prove. **Done.**
2. **`pungitore-core`** — orientation commands, global rules install, the four Hard
   Rules. **Done.**
3. **`pungitore-herdr`** — MCP server, monitor, panel mod.
4. **`pungitore-learning`** — capture, staging, promotion.

This repository builds itself with its own tools from the first commit.

## Machine setup

Two changes to `~/.claude/settings.json`, both made on 2026-11-16:

**`CLAUDE_CODE_EFFORT_LEVEL` removed.** The variable sat at the top of the effort
resolution order and overrode the `effort:` frontmatter of every skill, command and
agent, leaving the whole routing model inert (ADR-0009). A backup sits at
`settings.json.bak-20261116-pungitore-effort`.

It reaches the process by two other routes, and both stay closed. `cctx`, the
launcher at `~/.local/bin/cctx`, writes the variable into an inline `--settings`
layer, which outranks the frontmatter — so `cctx` is called without an effort level.
And a Claude Code process that started while the line was still in the file keeps the
variable in its own environment and hands it to every tool it spawns, so the override
cleared at the next restart rather than at the edit.

**`CLAUDE_CODE_PLUGIN_PREFER_HTTPS=1` added.** The machine's SSH key
`~/.ssh/github_rsa` is a **deploy key scoped to the `sanctuary` repository**, so
GitHub authenticates it and then reports "Repository not found" for anything else —
and GitHub refuses to reuse a deploy key across repositories. Claude Code probes SSH
first on every marketplace clone, so without this it would fail the probe and fall
back to HTTPS on every add and update. With it, the clone goes straight to HTTPS
using the `gh` credential helper already configured globally.

### The install loop

The install cache is **keyed by version**:
`~/.claude/plugins/cache/pungitore/<plugin>/<version>/`. `claude plugin update`
compares versions and reports "already at the latest version" when the version is
unchanged, so a commit that changes files without bumping the version never reaches
the installed copy.

The loop is therefore: bump the version → push → `claude plugin marketplace update
pungitore` → `claude plugin update <plugin>` → **restart Claude Code**, which the
updater states explicitly. Everything in this repository is written against that
sequence.

## Open risks

| Risk | Why it matters | Mitigation |
|---|---|---|
| Herdr's API is documented only in a generated `herdr.d.ts` and `AGENTS.md`; its source is not on disk | The mod may break on a Herdr upgrade | Pin against the shipped version; keep the mod thin |
| The Stop hook stops after eight consecutive blocks | A repo with failing tests could loop | Raise `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP`; honour `stop_hook_active` |
| The Learning Loop can learn something wrong | Memory poisoning, repeated every session | Staging, validation, and never learning Hard Rules |
| `shared.json` is written by the running Herdr app | Direct writes are silently lost | Route every write through Herdr's own API |

## Documents

- [GLOSSARY.md](./GLOSSARY.md) — the vocabulary
- [docs/adr/](./docs/adr/) — twelve decision records
- [docs/deferred-tools.md](./docs/deferred-tools.md) — what we chose not to install, and
  the condition that would change each answer

## Source

Designed from *Mejores Prácticas en Claude Code* (EPUB, November 2026), in this
repository. Claims carried over from that document are attributed there rather than
independently verified; claims about this machine were checked on 2026-11-16.
