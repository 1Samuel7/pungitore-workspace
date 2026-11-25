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
