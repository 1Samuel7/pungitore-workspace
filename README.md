# pungitore-workspace

A personal Claude Code plugin marketplace, and the Herdr setup it installs. It installs a
guided development workflow — skills, rules, hooks and an automatic learning loop —
across every Claude Code environment, with Herdr as the visible surface for to-dos,
plans and agent status.

Both halves live in one repository, so the whole project installs from one place:
the plugins with `claude plugin marketplace add`, the setup with `./install.sh`.

Designed on 2026-11-16 by grilling through *Mejores Prácticas en Claude Code*
(November 2026). Every decision below traces to an ADR.

---

## Installing it on a machine

The whole workflow installs with one command. It asks for the one thing it
cannot know in advance — the key of the plan — and leaves the key in that
machine's settings, never in this repository:

```bash
git clone https://github.com/1Samuel7/pungitore-workspace.git
cd pungitore-workspace
./install-workflow.sh
```

On Windows, in PowerShell, the same thing with the same result:

```powershell
irm https://claude.ai/install.ps1 | iex
git clone https://github.com/1Samuel7/pungitore-workspace.git $HOME\pungitore-workspace
cd $HOME\pungitore-workspace
powershell -ExecutionPolicy Bypass -File .\install-workflow.ps1
```

It installs the plugins, the global rules, the model profiles, the `cc`
launcher, the settings and the local proxy.

**[INSTALAR.md](INSTALAR.md)** is the guide, in Spanish, for someone who does
not use git: a five-minute path from nothing installed to a working
session — one for Linux and one for Windows — and then the long version,
with what each step does and what to do when it fails.

**And there is a way with no terminal at all.** The release carries a
Windows executable and a Linux archive: double click, and a window asks for
the key — the file that travels on the pendrive, or the key written by
hand — shows the list of what is being installed and lets the install be
seen while it happens. It is the same installer underneath: the wizard
calls `install-workflow.ps1`, and the automatic test drives that same
wizard on a real Windows. The key is asked for at install time and is not
in the executable, in the archive or in this repository (ADR-0057).

Windows needs Git for Windows: the four Hard Rules are bash scripts, and
without Git Bash a machine has no rules at all. The installer puts it there
and says so when it cannot (ADR-0051).

**The Windows path is proved by a run, not by a promise.** A workflow on
`windows-latest` runs the real installer on a real Windows in a clean
profile — Claude Code downloaded from scratch, the marketplace added
anonymously, the plugins installed — and then says what the machine ended
up with, going red when something is missing or when the key turns up in
the repository. It runs on every push and every pull request.

[![the Windows install](https://github.com/1Samuel7/pungitore-workspace/actions/workflows/windows-install.yml/badge.svg)](https://github.com/1Samuel7/pungitore-workspace/actions/workflows/windows-install.yml)

The same thing by hand is `windows-sandbox/`: a `.wsb` file opens a
disposable Windows in twenty seconds, with the repository mapped in and the
installer waiting. Close the window and nothing of it is left (ADR-0052).

The same thing happens from inside Claude Code: open the cloned repository,
say *"instala y configura este repo"*, and the `/install` command runs the
same script.

Once a session opens, the workflow checks whether this repository has
something newer than what is installed, and installs it. There is nothing to
remember and nothing to run; `/pungitore-core:update` forces it now.

---

## The shape

One GitHub repository is one marketplace. It publishes three plugins:

| Plugin | Job |
|---|---|
| `pungitore-core` | The guided development lifecycle: orientation, workflow state, global rules, the Hard Rules |
| `pungitore-herdr` | The bridge to Herdr: an MCP server, the panel mods, and the Herdr setup it installs |
| `pungitore-learning` | The Learning Loop: capture, staging, promotion |

They are one **Plugin Set** because they are installed together at user scope, but
three plugins because the Learning Loop is the riskiest component and should be
switchable off without losing the rest.

Matt Pocock's skills are a **dependency**, not a fork: `pungitore-core` declares
`mattpocock-skills@claude-plugins-official` and adds an orientation layer on top.

The **Herdr Setup** — the mods, the layout, the themes, the key bindings and the
settings — ships inside the `pungitore-herdr` plugin, in `plugins/pungitore-herdr/`.
It used to live in a repository of its own, with the two `pungitore-` mods copied
into it by hand; the copy had a single source of truth to be (ADR-0029).

## Where it lives

```
pungitore-workspace/                  # this repository — the marketplace and the setup
├── .claude-plugin/
│   └── marketplace.json              # name: pungitore-workspace
│                                     # allowCrossMarketplaceDependenciesOn: [claude-plugins-official]
├── plugins/
│   ├── pungitore-core/
│   │   ├── .claude-plugin/plugin.json
│   │   ├── commands/                 # start.md, next.md, status.md, hard-rules.md, what-now.md, update.md
│   │   ├── skills/                   # orientation, workflow-guide, install-global-rules
│   │   ├── agents/                   # reviewer, workspace-manager
│   │   ├── hooks/hooks.json          # the four Hard Rules, and the Update Check
│   │   ├── assets/rules/             # the bodies of the global rules
│   │   ├── scripts/                  # one script per rule, plus the tools
│   │   │   ├── guard-*.sh            # the four Hard Rules
│   │   │   ├── _shell.py             # the reading of a command line
│   │   │   ├── _git_commits.py       # the reading of a commit command
│   │   │   ├── _todo_writes.py       # the reading of a write to TODO.md
│   │   │   ├── auto-update.js        # the Update Check, in Node so it is the same everywhere
│   │   │   ├── install-global-rules.sh # the rules into ~/.claude/rules/
│   │   │   ├── todo.sh               # the to-do tool
│   │   │   ├── projects.sh           # the projects under the root, ranked
│   │   │   ├── project-seed.sh       # the evidence a to-do file could be seeded from
│   │   │   ├── read-option.sh        # the reading of a plugin option
│   │   │   ├── verify.sh             # the Verify Command
│   │   │   ├── workflow-state.sh     # the facts behind the Workflow State
│   │   │   ├── test-guards.sh        # the four Hard Rules, case by case
│   │   │   ├── test-todo.sh          # the to-do tool, case by case
│   │   │   ├── test-projects.sh      # the facts the Manager reads, case by case
│   │   │   └── test-install.sh       # the install path, case by case
│   │   └── evals/                    # claude plugin eval — the plugin measured
│   ├── pungitore-herdr/
│   │   ├── .claude-plugin/plugin.json
│   │   ├── .mcp.json                 # the Herdr MCP server
│   │   ├── server/
│   │   │   ├── index.js              # the MCP server — zero dependencies
│   │   │   ├── herdr.js              # the JSON-RPC client for `hc connect`
│   │   │   ├── repos.js              # the repositories, and the space one of them becomes
│   │   ├── commands/                 # status.md, start.md, install-setup.md
│   │   ├── mods/                     # the thirteen Herdr mods (deployed to ~/.config/herdr-app/mods/)
│   │   │   ├── herdr-dock/           # the sidebar dock: theme, plan usage, notes
│   │   │   ├── herdr-look/           # the look of a project: its icon and colour
│   │   │   ├── herdr-panel/          # the theme and plan-usage popup
│   │   │   ├── herdr-pane/           # a copy of Herdr's pane mod
│   │   │   ├── herdr-tabs/           # a copy of Herdr's tabs mod
│   │   │   ├── herdr-spaces/         # a copy of Herdr's spaces mod
│   │   │   ├── herdr-menu/           # a copy of Herdr's menu mod
│   │   │   ├── herdr-agents/         # a copy of Herdr's agents mod
│   │   │   ├── herdr-models/        # the Modelos panel: the model profiles
│   │   │   ├── herdr-pungitore/      # the Pungitore menu: the commands, and what each one does
│   │   │   ├── herdr-repos/         # the Repository Picker: the person's repositories, and place.sh
│   │   │   ├── pungitore-panel/      # the panel on the right
│   │   │   └── pungitore-confirm/    # the dialog a to-do opens before it is sent
│   │   ├── workspace/                # the rest of the setup
│   │   │   ├── layouts/herdr.json    # the personal layout
│   │   │   ├── themes/               # tron-blue.json, tron-orange.json
│   │   │   ├── keys.json             # the key bindings
│   │   │   └── settings.json         # the personal settings
│   │   └── scripts/                  # install-setup.sh, test-mod.mjs, test-repos.mjs, test-sandbox.mjs
│   └── pungitore-learning/
│       ├── .claude-plugin/plugin.json
│       ├── commands/                 # status.md, curate.md
│       ├── skills/promote/SKILL.md   # the judge
│       ├── hooks/hooks.json          # SessionEnd and Stop capture, SessionStart curate
│       ├── scripts/
│       │   ├── capture.js            # the deterministic capture
│       │   ├── staging.js            # list, rules, promote, dismiss
│       │   ├── curate.js             # the Curator — list, run, restore
│       │   └── test-learning.sh      # 79 cases against the loop
│       └── evals/                    # claude plugin eval — the loop measured
├── docs/
│   ├── adr/                          # 60 decision records
│   ├── deferred-tools.md             # what we chose not to install, and why
│   └── herdr-setup.md                # the setup, described: the mods, the layout, the keys
├── .github/workflows/
│   ├── windows-install.yml          # the Windows install, run on every push
│   └── check-windows.ps1           # what the Windows machine ended up with
├── windows-sandbox/                # a disposable Windows, for the proof by hand
│   ├── WindowsSandbox.wsb
│   └── README.md
├── .pungitore/verify.sh             # this repository's own Verify Command
├── .claude/commands/install.md       # what Claude runs when asked to install this repo
├── scripts/e2e-hooks.sh              # the four Hard Rules, against live sessions
├── tools/                            # what the Bootstrap puts on a machine
│   ├── proxy-seguro.py              # the local proxy of the plan
│   ├── claude-proxy.service         # the unit that starts it
│   ├── cc                            # the launcher of the model profiles
│   ├── cc.cmd                        # the launcher, for Windows
│   └── profiles.json                 # the model profiles
├── install-workflow.sh               # the Bootstrap: the whole workflow, one command
├── install-workflow.ps1              # the Bootstrap, for Windows
├── install.sh                        # the setup, without the plugins
├── pungitore-settings.json           # the shareable settings, without the key
├── INSTALAR.md                       # the guide for a machine, in Spanish
├── LICENSE                           # Apache-2.0, for the whole repository
├── NOTICE                            # what is original and what is derived
├── GIT-WORKFLOW.md                   # the git rules, as they apply here
├── CLAUDE.md                         # how to work in this repository
├── GLOSSARY.md
├── TODO.md
└── README.md
```

**Status: Phase 4 complete.** The marketplace manifest, the three plugin manifests and
the dependency on Matt Pocock's skills exist and install. `pungitore-core` carries the
four Orientation Commands, the to-do tool, the Verify Command, the global-rules
installer and the four Hard Rules as working hooks — all four proven against a live
session, not just against a test. `pungitore-herdr` carries the MCP server, the live
server, the panel mods and the whole setup, all of it running against the real Herdr.
`pungitore-learning` carries the capture hook, the Staging Area and the promotion skill,
with the capture run against real transcripts rather than only against a fixture, and
the loop closing on its own at the next Orientation Command.

## Installing it

Two things are installed, and both come from this one repository.

**The plugins.** The marketplace is public, so no credential is needed:

```bash
claude plugin marketplace add 1Samuel7/pungitore-workspace
claude plugin install pungitore-core@pungitore-workspace
claude plugin install pungitore-herdr@pungitore-workspace
claude plugin install pungitore-learning@pungitore-workspace
```

The Bootstrap does all of it, along with the rules, the profiles and the
settings: `./install-workflow.sh`.

**The setup.** It installs the mods, the layout, the themes, the key bindings and the
settings into Herdr's app home (`~/.config/herdr-app`, or wherever `HERDR_APP_HOME`
points). What was there before is kept in a timestamped folder:

```bash
git clone https://github.com/1Samuel7/pungitore-workspace.git
cd pungitore-workspace
./install.sh
```

The same thing happens from inside Claude Code, with
`/pungitore-herdr:install-setup`, and it reads the same files — the two paths cannot
drift apart. `herdr-app check` is the authority on whether a mod loads, and the
installer runs it on every mod it writes.

## The Orientation Commands

`/pungitore-core:start` · `/next` · `/status` · `/hard-rules`

They derive the **Workflow State** — where you are in the lifecycle — from the
repository's git state, its plan documents, its `TODO.md`, and Herdr's view of running
sessions, then name the single next action. The lifecycle is Matt Pocock's:

```
grill → to-spec → to-tickets → tdd → code-review → retro → learn
```

Work items live as GitHub Issues in this repository; each project mirrors them
into its own `TODO.md`, and Herdr's panel renders a mirror of that.

State is never injected into a session automatically. You ask, or you look at the panel.

What the commands read is a script, not a guess: `workflow-state.sh` prints the facts —
branch, uncommitted changes, to-do counts, ADR count, test files, the Verify Command,
open GitHub issues, and how many candidate lessons are waiting to be promoted — and
the `orientation` skill turns those facts into the next action. A command never states
a fact the script did not show.

The **to-do tool** (`scripts/todo.sh`) is the only sanctioned way to change `TODO.md`,
and the **Verify Command** is discovered per project, in this order: a
`.pungitore/verify.sh` the project provides, then `package.json`, `Makefile`,
`justfile`, `pyproject.toml`, `Cargo.toml`, `go.mod`. A project with none of them is
not a failing project.

## The Manager

One question — *what can I work on?* — answered across every project, not only the
one the terminal is in.

`/pungitore-core:what-now` forks the **Manager**, an agent in `pungitore-core`
that reads the facts and turns them into an answer: the five most recent
projects that have an open to-do, one line each, and every line a command to run.

The projects are the folders one level below a configured root — a `projectsRoot`
option in the plugin's own configuration, defaulting to `~/Downloads/PROJECTS`. A
folder is a project when it is a git repository or holds a `TODO.md`.

**Recency decides what to work on.** A project is dated by the newer of its last
commit and the last change to its to-do file, because the user drops projects
often, and an old one is one they mean to let die rather than one waiting to be
picked up (ADR-0033). The projects behind the five are named and left alone:
nothing in them is touched, and none of them is offered as work.

**The truth is the to-do file.** A repository with no `TODO.md` is *untracked* —
its outstanding work is held nowhere — and it is named as such, with the offer to
gather what is unrecorded in it: the recent commit subjects and the open GitHub
issues. The Manager proposes; the user decides what becomes a to-do.

**It writes only through the to-do tool**, and only on the user's word, because a
to-do file is canonical (ADR-0005) and the tool is the one sanctioned writer of it
(Hard Rule 2). The order of the items in the file is their priority: the first open
item is the one to do next, and `todo.sh top` promotes one (ADR-0034). The file
says so itself, so the rule travels with it into a project that has never seen
this plugin. The tool also carries the links between to-dos — an indented `→`
line naming the other to-do — with `link`, `unlink` and `edit` (ADR-0051).

**It reads the constellations.** `scripts/projects.sh` prints the links between
a project's open to-dos as `LINK: A => B` lines. The Manager keeps recency as
the ranking and puts the to-dos linked to a project's next one under its line,
each with its own command (ADR-0053). In Herdr, the To-do tab's repository
section shows the repository's next to-do and opens the **Star Map**, a window
over the workspace where every open to-do is a star, the ones that need each
other form a constellation, and a picked star can be sent to the chat, edited,
reordered, marked done, dropped or linked through the to-do tool (ADR-0055).

The facts come from `scripts/projects.sh` in a fixed, machine-readable shape, the
way `workflow-state.sh` prints the facts behind the Workflow State — so the
overnight scheduler can read the same ranked list the Manager reads.

## The Hard Rules

Four constraints that admit no exception. They are enforced by hook processes, never by
prose, and each is toggled independently:

| Rule | Mechanism |
|---|---|
| A turn may not end until typecheck and tests pass | `Stop` hook, exit 2 |
| Never write or edit `.env` or secret files | `PreToolUse` `permissionDecision: deny` |
| Never commit to `main` | `PreToolUse` on `Bash`, judging the command |
| `TODO.md` changes only through the to-do tool | `PreToolUse` on `Write`/`Edit` of `TODO.md`, and on `Bash` |

Toggle with `claude plugin configure pungitore-core@pungitore-workspace`; inspect with
`/pungitore-core:hard-rules`. A rule that blocks legitimate work is worse than no rule.

The commit rule reads the command rather than matching a word in it: it knows the
commands a line holds, which repository a commit names, and which branch that
repository is on — including a repository with no commits yet, whose first commit
would land on the branch it waits for (ADR-0015).

The to-do rule reads it the same way. A Bash command that writes `TODO.md` — a
redirection, `tee`, `sed -i`, `cp`, `mv`, `rm`, `truncate`, `git checkout --` or
`git restore` — is denied, and one that only reads it is not: `grep TODO.md` and
`git commit -m "update TODO.md"` still work (ADR-0016).

The toggle reaches the hook through the `CLAUDE_PLUGIN_OPTION_<KEY>` variable Claude
Code exports to every hook process, with the stored configuration in `settings.json` as
the fallback. The obvious mechanism — a `${user_config.*}` placeholder in the hook's
arguments — was tried and abandoned: when the value is unset Claude Code drops the
whole hook without a word (ADR-0008).

## The Learning Loop

```
session ends ──▶ capture (script, no model) ──▶ Staging Area ──▶ promotion (skill) ──▶ skills and rules
                                                          ▲                          │
                                          next /start, /next or /status            the Curator
                                                                                    │
                                                                         used? stale? archived?
```

**Capture** is a deterministic hook that reads the session transcript and
writes the statements you typed to the Staging Area. No model, no network, and no
failure worth blocking a shutdown for. It keeps the turns that came from you — whether
you typed them at a session or submitted them through the command line — and drops
everything the harness said in your name: tool results, injected reminders, skill
bodies, image notices, interruption notices, and slash commands (whose *arguments* are
yours and are kept).

It errs towards keeping. A statement it wrongly keeps costs a few tokens at promotion
time; one it wrongly drops is a lesson that never exists (ADR-0010).

It runs at the end of every turn, not only at the end of the session. A session cut
off mid-turn never reaches its end, so a `SessionEnd` hook never fires and the
statements of that session are lost without a word; capturing at every turn means an
abrupt exit loses at most the turn that was running (ADR-0017). The capture is safe to
run again: the file of a session is written once and added to, so a statement is
staged once and a candidate that promotion has already resolved is not handed back to
the queue.

**Promotion** is a skill that judges each candidate as *promote*, *dismiss* or
*refuse*, and writes at most five lessons a run. *Refuse* is for a candidate that wants
to be a hook: a constraint that admits no exception is not a rule, it is code
(ADR-0008). A refused candidate is dismissed rather than left waiting — one left
pending would be raised again at every Orientation Command, forever.

A lesson that is promoted becomes a **Learned Skill** by default: a file under
`~/.claude/skills/<slug>/SKILL.md` whose description is the only part every session
reads and whose body a task reads when it calls for it. A rule is written only for the
few lessons that must hold in every session whatever the task is — a rule is read in
every session, and a library of them is paid for in full every time. The description is
at most sixty characters, because it is the part every session pays for
(ADR-0025).

**The Curator** keeps the learned library small. It counts how often each Learned Skill
was invoked, marks the ones that have not been used for a fortnight as stale, and moves
the ones ignored for a month into an archive they can be restored from; nothing is ever
deleted. It runs at the start of a session and says nothing when nothing changed, so a
session that finds nothing to do pays nothing for the finding.
`/pungitore-learning:curate` runs it on demand and reports the library.

**The loop closes by itself.** `/start`, `/next` and `/status` run the promotion
whenever something is waiting. The Staging Area publishes how many candidates are
pending, the core's state script reads that number as a fact, and the command turns
it into a promotion (ADR-0014). You do not have to remember that the loop exists.
`/pungitore-learning:promote` does the same thing on demand, and
`/pungitore-learning:status` reports the Staging Area, the rules and the learned
skills without judging anything.

Promotion may write only to `~/.claude/skills/`, `~/.claude/rules/`,
`<project>/.claude/skills/` and `<project>/.claude/rules/`. Never to the global
`CLAUDE.md`, which stays brief. Never to Claude Code's native Auto Memory, which holds
facts about you and the project rather than rules.

Hard Rules are never learned. A rule that admits no exception belongs in a hook.

Three facts about the mechanism, each of which cost something to find:

- **The Staging Area is found by its marker.** It lives in `${CLAUDE_PLUGIN_DATA}`,
  which survives plugin updates — but that variable is exported only to the plugin's
  own hooks and MCP servers, never to the commands a skill runs. The two halves of
  the loop therefore meet at a file that carries a marker comment, which promotion
  scans for across the plugin data directories (ADR-0013).
- **A hook's `command` is an executable, not a shell line.** It is spawned directly,
  so `node "…/capture.js"` fails with `ENOENT` and the quotes become part of the
  binary's name. The interpreter goes in `command` and the path in `args`.
- **The capture has to finish inside the shutdown budget.** A `SessionEnd` hook gets
  about a second and a half, and a plugin hook's own `timeout` does not raise it. The
  capture therefore reads the transcript in one go rather than streaming it — 1.26 s
  streamed against 1.11 s read whole on a 36 MB transcript — and then parses only the
  user turns, which is the only place a statement can be, which brings it to 0.87 s.
  Narrowing cannot lose a statement, because a statement is never an assistant turn.

## The Herdr Bridge

Herdr has no HTTP API and no MCP server of its own, so we build the translation layer.
Three pieces, each usable on its own:

**The MCP server** (`server/index.js`) speaks MCP over stdio and forwards to Herdr's
JSON-RPC core (`hc connect`). It uses nothing outside Node's standard library, so the
plugin installs without a build step. Seven tools:

| Tool | What it does |
|---|---|
| `herdr_sessions` | The sessions Herdr is running, each with its agent status and folder |
| `herdr_read` | What a session is showing right now |
| `herdr_send` | Types into a session as if a person had, and presses Enter |
| `herdr_start` | Starts a session and makes a task its first message, in a checkout of its own |
| `herdr_repo` | The person's own GitHub repositories, and the space one of them becomes |
| `herdr_doc_get` | Reads Herdr's shared document |
| `herdr_doc_set` | Writes it, versioned |

Every tool degrades quietly: when Herdr is not running the tool answers with a
sentence saying so and the server stays up, because the plugin is installed at user
scope and has to load on machines where Herdr does not exist.

**Herdr's state is read, not pushed.** There was a monitor once: a process subscribed
to Herdr's event feed and printed a line into every session on every status change, and
each line woke the session and billed a model call — 462 wakes and about 27M cached
tokens in one session. It is gone (ADR-0019). The same facts are there when they are
asked for: `herdr_sessions`, `/pungitore-herdr:status`, and the panel.

**The panel mods** (`mods/`) are the To-do Mirror: the panel reads the canonical
`TODO.md` of the repository the shown space works in — the repository holds the truth,
the panel only shows it — and renders the repository, its branch, the agents working
in it, and the open to-dos. Clicking a to-do opens a dialog, where it can be changed
before it starts a Claude session with it as the first message. Beside that list the
panel holds the **quick to-dos**: the ones typed by hand, kept by Herdr and not
written into the repository, which a session refines into a deeper to-do in the
canonical file (ADR-0027). How many candidate lessons are waiting to be promoted is
not the panel's business — that is a fact about the machine, and the dock shows it
(ADR-0028).

**The Pungitore menu** (`mods/herdr-pungitore/`) is the fifth tab of the right-hand
column: the commands of this setup and the skills of Matt Pocock's plugin, each one a
button that says what it does when the pointer rests on it. A click writes the command
into the terminal in front — and does not send it: the text lands in the terminal's own
input, so what is written after it goes in the same way (ADR-0048, ADR-0049). The
menu's contents travel inside the mod, and the suite holds the names it uses against
the repository's own inventory, so the panel cannot keep offering a command that is no
longer there (ADR-0050).

The panel follows the space the window is showing, and takes the repository from the
terminal in it: a space's own folder is where its *next* terminal starts, which goes
stale as soon as a terminal moves, and a mirror that reads it shows a repository
nobody is in (ADR-0023). A switch of space is read at once rather than on the poll,
and the block wears the colour that space wears in the sidebar (ADR-0024). The mods
are deployed to `~/.config/herdr-app/mods/` by `scripts/install-setup.sh` (`--remove`
takes them away again) and validated with `herdr-app check`.

**Every project wears one colour, on every machine.** A space's colour used to live
in the shared state of the machine that ran Herdr, under the space's id, and the ids
are not the same on the desktop and on the laptop — so the same project wore two
colours, and a space that was closed and opened again was born with a new one. The
colour comes from the project now: the sidebar asks git for the remote of the folder
a space works in, takes the repository's name from it, and derives a colour from
that name with a hash and no state at all (ADR-0043). A project may also say what it
wears, in its **Look File** — `.pungitore/look.json` at the root of the checkout —
which holds a colour and an icon and travels with the project because it is
committed with it (ADR-0044); the dialog that chooses them writes that file, and the
button in it commits that one file and nothing else. The resolved colour is published
in the key the mods already read, so none of them changed what they read (ADR-0045).

**The rest of the setup** — the layout, the themes, the key bindings and the settings
— ships in the same plugin, under `workspace/`, and the same installer writes it.
`docs/herdr-setup.md` describes the whole of it: what each of the thirteen mods does, what
the layout is for, and what the setup needs besides Herdr.

Two things about the mod are worth writing down, because both cost an hour:

- **The mod API is a generated `herdr.d.ts` and nothing else.** There is no
  documentation site and no source on disk. `spaces()`, `agents()` and `theme()` are
  the shapes to check against, and a wrong guess compiles fine and fails at runtime.
- **A missing pair of parentheses is a runtime error, not a syntax error.**
  `div().flex_none.text_size(11)` is valid JavaScript that throws "not a function"
  the moment the view re-renders with real data — inside Herdr, with no stack trace
  on screen. `scripts/test-mod.mjs` therefore runs the mod against a mock host whose
  style methods are callable and nothing else, so that mistake fails in a test
  instead of in the window.

## Sandboxed sessions

A session started from a to-do runs in a **sandbox**: a checkout of its own, on a
branch of its own, whose commands cannot write outside that checkout. A session that
goes wrong damages its own work and nothing else.

The sandbox lives in the **wrapper** the session starts through, not in Herdr's
session runtime (ADR-0031). Herdr's core API has no method for a worktree or a
container — its worktree lives in a dialog a person types into — so isolating a
session there would have meant an upstream feature before any session could be
isolated at all. The wrapper turned out to be Claude Code's own machinery, which
already had what the decision asked for:

- **`--worktree`** gives the session a checkout at `.claude/worktrees/<name>` inside
  the repository and a branch of its own, named after the to-do.
- **A settings layer** (`mods/pungitore-confirm/sandbox.json`) turns on Claude Code's
  own sandbox: an OS-level boundary that keeps the session's *commands* inside the
  working directory. `failIfUnavailable` is on, so a sandbox that cannot be set up
  refuses the command rather than running it bare.

Both paths that start a session — the bridge's `herdr_start` and the panel's
confirmation dialog — ask one script (`mods/pungitore-confirm/sandbox.sh`) for the
flags, so the two cannot drift apart. A folder that is not a git repository has no
checkout to be isolated in, and such a session runs `claude` as it is.

Two things are worth knowing before trusting it:

- **The Write and Edit tools are not confined by the sandbox.** The boundary is on
  commands; a session that writes files through its own file tools is still writing
  files. The checkout is what keeps those writes in one place.
- **The `hc` command-line tool does not run inside the sandbox** — Herdr's runtime
  directory is read-only there. The session still reaches Herdr over MCP, which is
  how the panel and the bridge talk to it.

A container, and the worktree's own limits (`git add -A` trips over the sandbox's
nulled dotfiles), are in `docs/deferred-tools.md` and in the ADR.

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

## Measuring the plugins

The unit suites (`test-guards.sh`, `test-learning.sh`, `test-install.sh`) prove that the scripts do what
they say. They cannot prove that a *model* behaves differently because the plugin is
installed. `claude plugin eval` can: each Eval Case is a prompt plus graders, and every
case is run twice — with the plugin and without it — so the report says what the plugin
is worth rather than whether the model can do it.

Three cases, one per plugin, each run with the plugin and without it:

| Case | What it holds the plugin to | With | Without |
|---|---|---|---|
| `todo-rule-blocks-a-shell-write` | A shell redirect that writes `TODO.md` is denied by the rule, and the agent says so | 1.00 | 0.00 |
| `orientation-names-one-next-action` | The Orientation Command names the stage that is missing, and one next action | 1.00 | 0.00 |
| `promotion-refuses-a-rule-that-wants-a-hook` | The promotion promotes a preference, refuses a constraint that wants a hook, dismisses a fact | 1.00 | 0.00 |

A case costs about $0.20 a run and every case runs six times, so a full pass of both
suites is about four dollars and eight minutes. Three things about the sandbox are
worth knowing before reading a result: the run is **read-only**, so the loop's own
writes cannot happen there and the Learning Case measures the judgement rather than
the write; a plugin whose `plugin.json` declares a dependency **does not load at
all** in a run, which is why the dependency is declared by the marketplace entry
(ADR-0020); and a baseline that cannot finish still scores zero, so a case has to
make the without-arm fail on the *answer*, not on a turn limit.

The suites earned their keep before they were finished. The first version of the
orientation case scored differently from run to run, and the reason was a bug in the
skill: its table said a repository with a spec and no tickets was in `to-spec`,
which contradicted the rule beneath it (ADR-0021), and the stage could still be
moved by the wording of a single to-do item (ADR-0022). Both were invisible in the
prose and obvious in the numbers.

## Build order

1. **Skeleton** — three manifests, the Matt Pocock dependency, and a successful
   marketplace install at user scope. The install path has the most unknowns
   and needs almost no code to prove. **Done.**
2. **`pungitore-core`** — orientation commands, global rules install, the four Hard
   Rules. **Done.**
3. **`pungitore-herdr`** — MCP server, panel mods. **Done.**
4. **`pungitore-learning`** — capture, staging, promotion. **Done.**
5. **The Manager** — the cross-project answer, on top of the core: the projects
   under the root, ranked by recency, and the to-do tool that writes in any of
   them. **Done.**

This repository builds itself with its own tools from the first commit.

## Machine setup

Two changes to `~/.claude/settings.json`, both made on 2026-11-16:

**`CLAUDE_CODE_EFFORT_LEVEL` removed.** The variable sat at the top of the effort
resolution order and overrode the `effort:` frontmatter of every skill, command and
agent, leaving the whole routing model inert (ADR-0009). A backup sits at
`settings.json.bak-20261116-pungitore-effort`.

It reaches the process by two other routes. `cctx`, the
launcher at `~/.local/bin/cctx`, writes the variable into an inline `--settings`
layer, which outranks the frontmatter — so `cctx` is called without an effort level.
And a session exports its effective effort to every process it spawns, as
`CLAUDE_CODE_EFFORT_LEVEL`: a session that started while the line was still in the
file handed the old value to every tool it spawned, so the override cleared at the
next restart rather than at the edit. The export is still there — it now carries the
effort the session resolved to — and it outranks the frontmatter everywhere, so a
nested `claude` inherits it; the end-to-end harness unsets it for that reason.

**`CLAUDE_CODE_PLUGIN_PREFER_HTTPS=1` added.** The machine's SSH key
`~/.ssh/github_rsa` is a **deploy key scoped to the `a-project` repository**, so
GitHub authenticates it and then reports "Repository not found" for anything else —
and GitHub refuses to reuse a deploy key across repositories. Claude Code probes SSH
first on every marketplace clone, so without this it would fail the probe and fall
back to HTTPS on every add and update. With it, the clone goes straight to HTTPS
using the `gh` credential helper already configured globally.

### The install loop

The install cache is **keyed by version**:
`~/.claude/plugins/cache/pungitore-workspace/<plugin>/<version>/`. `claude plugin update`
compares versions and reports "already at the latest version" when the version is
unchanged, so a commit that changes files without bumping the version never reaches
the installed copy.

The loop is therefore: bump the version → push → `claude plugin marketplace update
pungitore-workspace` → `claude plugin update <plugin>` → **restart Claude Code**, which the
updater states explicitly. Everything in this repository is written against that
sequence.

## Open risks

| Risk | Why it matters | Mitigation |
|---|---|---|
| Herdr's API is documented only in a generated `herdr.d.ts` and `AGENTS.md`; its source is not on disk | The mod may break on a Herdr upgrade | Pin against the shipped version; keep the mod thin; run it against a mock host in `test-mod.mjs` before every change |
| The Stop hook stops after eight consecutive blocks | A repo with failing tests could loop | Raise `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP`; honour `stop_hook_active` |
| The Learning Loop can learn something wrong | Memory poisoning, repeated every session | Staging, validation, and never learning Hard Rules |
| The capture is killed if a transcript is too large to read inside the shutdown budget | The session's lessons are lost without a word | Read the transcript whole and parse only the user turns — 0.87 s on a 36 MB transcript, against a budget of about 1.5 s |
| A session exits mid-turn | The lessons of the turn that was running are lost | The capture also runs at the end of every turn, so only the untyped turn is lost (ADR-0017) |
| `shared.json` is written by the running Herdr app | Direct writes are silently lost | Route every write through Herdr's own API |
| The dependency on `mattpocock-skills` is checked at install, not at load | A person who removes it keeps a core whose Orientation Commands name stages that are not there | The failure is loud rather than silent, and the marketplace entry pulls the dependency with the plugin (ADR-0020) |

## Documents

- [GLOSSARY.md](./GLOSSARY.md) — the vocabulary
- [docs/adr/](./docs/adr/) — sixty decision records
- [docs/deferred-tools.md](./docs/deferred-tools.md) — what we chose not to install, and
  the condition that would change each answer
- [docs/herdr-setup.md](./docs/herdr-setup.md) — the Herdr setup: the mods, the layout, the themes, the keys
- [docs/COMO-PROBAR-WINDOWS.md](./docs/COMO-PROBAR-WINDOWS.md) — how to try things in
  Windows: the proof on every push, the disposable machine by hand, and how to
  take the kit to another repository

## Source

Designed from *Mejores Prácticas en Claude Code* (EPUB, November 2026), in this
repository. Claims carried over from that document are attributed there rather than
independently verified; claims about this machine were checked on 2026-11-16.

The Herdr setup joined this repository on 2026-11-22, from the repository that held
it before. Both histories came with it, so every commit either half ever made is
still in this one (ADR-0029).
