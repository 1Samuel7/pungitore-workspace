# Pungitore — Personal Claude Code Workflow

A personal Claude Code plugin marketplace that installs a guided development
workflow — skills, rules, hooks and an automatic learning loop — across every
Claude Code environment the user works in, with Herdr as the visual surface for
to-dos and plans. The marketplace and the Herdr setup it installs live in one
repository, the Workspace.

## Language

**Core Workflow**:
The plugin carrying the guided development lifecycle: orientation, planning,
specification, execution, review and the rules that constrain them.
_Avoid_: main plugin, base plugin

**Herdr Bridge**:
The plugin connecting Claude Code to Herdr, made of an MCP server exposing Herdr's
core to Claude and a Herdr mod rendering the panel.
_Avoid_: connector, integration

**Learning Loop**:
The plugin that turns what happened in a session into what future sessions read.
_Avoid_: self-improvement, auto-memory

**Plugin Set**:
The three plugins published by this marketplace and installed together at user scope.
One set, three plugins, so that the riskiest piece can be removed without removing
the rest.
_Avoid_: bundle, suite

**Workspace**:
The single repository holding both halves of the project: the plugin marketplace
and the Herdr setup. One repository, so the whole project installs from one place
and the two halves are versioned together.
_Avoid_: monorepo, repo

**Herdr Setup**:
The mods, the layout, the themes, the key bindings and the settings that make a
Herdr window look and behave the way this one's does. It ships inside the Herdr
Bridge plugin and is installed into Herdr's app home.
_Avoid_: config, theme pack, skin

**Model Profile**:
A named bundle of the three numbers that decide what a session costs: the model
it runs on, how hard it thinks and how much context it keeps before it
compacts. One profile is one budget, chosen by name, and it is the same profile
in the terminal and in the panel.
_Avoid_: preset, tier, mode

**Hard Rule**:
A constraint that admits no exception and is therefore enforced in code — a hook
that blocks the action — rather than stated in prose.
_Avoid_: strict rule, absolute rule

**Soft Rule**:
A convention stated in prose that Claude is expected to follow but that no
mechanism guarantees. Where every rule used to live.
_Avoid_: guideline, preference

**Capture**:
The step in which a lesson observed during a session is written down.
_Avoid_: logging, recording

**Staging Area**:
The holding area where captured lessons live between Capture and Promotion.
Nothing in it affects behaviour yet.
_Avoid_: inbox, scratchpad

**Promotion**:
The step that moves a validated lesson from the Staging Area into the Learned Skill
or the rule that future sessions read.
_Avoid_: publishing, activation

**Learned Skill**:
A lesson the loop promoted into the skills a task calls for. Only its description
is read in every session; its body is read when a task calls for it.
_Avoid_: rule, note, memory

**Curator**:
The part of the Learning Loop that keeps the learned library small: it counts the
use of each Learned Skill, marks the unused ones, and archives the ones ignored
for long enough. Nothing is ever deleted.
_Avoid_: cleaner, pruner, janitor

**Candidate Lesson**:
A statement held in the Staging Area: captured from a session, waiting to be judged.
It is not a rule, and it changes nothing, until Promotion turns it into one.
_Avoid_: candidate, note, observation

**Workflow State**:
Where the user currently sits in the development lifecycle, from which the next
action is derived.
_Avoid_: phase, stage, mode

**Orientation**:
The act of surfacing the Workflow State and the next action, whether on demand
through a command or continuously in the Herdr panel.
_Avoid_: onboarding, briefing

**Orientation Command**:
One of `/start`, `/next` and `/status`, invoked to learn where the work stands and
what to do next. Never injected automatically into a session.
_Avoid_: dashboard, home

**Manager**:
The agent that answers what to work on, across every project, by reading their
to-do files. It names the work; it does not do it.
_Avoid_: orchestrator, dispatcher, scout

**To-do Mirror**:
Herdr's on-screen copy of the canonical `TODO.md` of the repository the shown
space works in. The repository holds the truth; Herdr holds the view.
_Avoid_: sync, projection, replica

**Quick To-do**:
A to-do typed by hand in Herdr and kept by Herdr, outside the repository's
`TODO.md`. It is a seed: a session refines it and the deeper to-do lands in the
canonical file. It belongs to one space.
_Avoid_: note, scratch item, informal to-do

**To-do Tool**:
The one sanctioned way to change a repository's `TODO.md`. Editing the file by
hand is a Hard Rule violation, because the tool is what keeps the To-do Mirror
consistent with the truth.
_Avoid_: todo script, checklist manager

**To-do Priority**:
The order of the items in a to-do file. The first open item is the one to do
next, and an item is moved into place deliberately.
_Avoid_: rank, position, importance

**Untracked Project**:
A project with no to-do file, so its outstanding work is held nowhere. It is
named as untracked; it is never a project with nothing to do.
_Avoid_: empty project, forgotten project, idle project

**Link**:
A connection recorded in a to-do file between two to-dos that need each other.
It is undirected: either end saying so is the same connection.
_Avoid_: edge, dependency, relation

**Constellation**:
The group of to-dos that need each other, joined by links in the to-do file. A
to-do with no link is a lone star.
_Avoid_: cluster, group, component

**Star Map**:
The Herdr window over the workspace that shows a repository's to-dos as a sky:
every open to-do is a star, the ones that need each other form a constellation,
and a done to-do is a faint star. Picking a star opens its card, which sends it
to the chat, edits it, reorders it, marks it done, drops it, or links it to
another star through the to-do tool.
_Avoid_: graph, dependency graph, mind map

**Sandboxed Session**:
An agent session that works in a place of its own, kept apart from the rest of
the machine: what it writes stays inside that place, and the work it does not
disturb what is already there.
_Avoid_: isolated session, contained session, safe session

**Verify Command**:
The command a project declares to mean "typecheck and tests pass". A project
without one is not a failing project, so Hard Rule 4 never blocks it.
_Avoid_: build, check, test suite

**Deferred Tool**:
A third-party tool that was considered and deliberately not adopted yet, recorded
together with the condition that would make us adopt it.
_Avoid_: rejected tool, parked tool

**Eval Case**:
One behaviour a plugin is measured against: the situation it is given and the
graders that decide whether the plugin changed the outcome. Every case is run with
and without the plugin, so the report says what the plugin is worth rather than
whether the model can do it.
_Avoid_: test, scenario, check

**Grader**:
The check that decides whether an Eval Case passed: a rule about the reply, a check
that a tool was called, or a model judging the reply against a rubric.
_Avoid_: assertion, verifier, judge

**Repository Picker**:
The dialog that lists the person's own GitHub repositories and turns the chosen
one into a space, on the machine the person chooses. A Repository Picker is
born of a repository; a space that was born of one is opened again, never
cloned twice.
_Avoid_: panel, repo browser, repository list

**Space Menu**:
The popup the sidebar's plus opens, where a space is born: empty, in a folder
the person picks, or of a repository of their own. The empty space is born in
the home of the machine the menu was opened for.
_Avoid_: popup, plus menu, new space dialog

**Projects Root**:
The folder under a machine's home where the person's projects live —
`~/Downloads/PROJECTS` by default — and where a repository the Repository
Picker clones lands.
_Avoid_: work root, projects folder, home

**Project Look**:
The colour and the icon a project wears, wherever it is opened. It travels
with the project, in its Look File, and it is the same on every machine.
_Avoid_: theme, style, skin, palette

**Look File**:
The file inside a project that holds its Project Look — `.pungitore/look.json`,
at the root of the checkout. It is committed with the project, so it travels
where the project travels.
_Avoid_: config, settings, manifest

**Pungitore Menu**:
The menu of the setup's own commands and of the skills it depends on, shown in
the panel's right-hand column. Each entry is a button that says what the
command does when the pointer rests on it, and a click writes the command into
the terminal in front without sending it, so what follows it can still be
written.
_Avoid_: help tab, command list, palette, launcher

**Session Ledger**:
The file where the conversations that are running are written down, so that they
can be put back where they were after the machine is turned off and on. It is
written while the agents run and read when they come back.
_Avoid_: session map, state file, save file

**Resumed Session**:
A conversation put back into its terminal after the machine came back: the same
conversation, continued where it was left, in the same folder.
_Avoid_: restored session, recovered chat, reloaded tab

**Bootstrap**:
The script that puts the workflow on a machine — `install-workflow.sh` — in one
command, asking only for what cannot be known in advance: the key of the plan.
The Bootstrap installs the plugins, the rules, the profiles and the settings,
and keeps a copy of what was there before.
_Avoid_: installer, setup wizard, init script

**Shared Key**:
The one key of the plan that several people use. It lives in each machine's own
settings and in no repository, and the Bootstrap asks for it because a secret
in a public repository is a secret that is already burnt.
_Avoid_: master key, team key, shared token

**Update Check**:
The moment a session opens and the workflow asks the repository whether it has
something newer than what is installed. It is throttled, it is silent when
there is nothing to say, and it installs what is behind on its own.
_Avoid_: auto-update, sync, refresh

**Wizard**:
The window that guides someone who does not live in a terminal through the
install: it asks for the key, shows what is going to be installed, and lets
the install be seen while it happens. It is a way to call the Bootstrap, not
another installer.
_Avoid_: setup wizard, installer GUI, first-run assistant

**Key File**:
The file that carries the key of the plan from one person to another — on a
pendrive, or by any other means — so that the key is never typed into a
window that could keep it. A JSON file with the key in `apiKey`, or a text
file with the key on the first line.
_Avoid_: secret file, credential file, keyring export

**Windows Test Kit**:
The three files that let any repository try its own code on Windows: the
workflow that runs on a real Windows on every push, the checker that says
what the machine ended up with, and the disposable Windows to watch it by
hand.
_Avoid_: test harness, CI pack, sandbox bundle
