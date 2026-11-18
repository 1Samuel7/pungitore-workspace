---
name: promote
description: Turn the statements captured at the end of past sessions into the skills and rules that future sessions read. Use when the Staging Area is not empty, or when asked to promote, learn or review what the Learning Loop captured.
effort: medium
allowed-tools: Bash, Read, Write
---

# Promote

The Learning Loop captures at the end of a session and promotes at the start of
the next one. Capture is a script and never uses a model. Promotion is where
judgement is needed, and it is yours.

A candidate becomes a lesson only when it would change how you work in a
*future* session, in a way that is not already written down.

## 1. Read the Staging Area

```bash
"${CLAUDE_PLUGIN_ROOT}/scripts/staging.js" list
```

If that path does not expand, the plugin root is the directory holding this
file's parent (`SKILL.md` sits in `skills/promote/`); the script is in
`scripts/` beside it.

The listing shows each candidate with its id and its status, then the rule files
that exist. If it says the Staging Area is empty, say so and stop — there is
nothing to promote.

A candidate's id is qualified with the session it came from — `a1b2c3#C1` —
because two sessions both have a `C1`. Use the id exactly as the listing
shows it. A bare `C1` works only when one candidate of that name is still
waiting; when several are, the script refuses rather than guess.

Read the existing rules before writing anything, so that a new rule does not
restate one that is already there:

```bash
"${CLAUDE_PLUGIN_ROOT}/scripts/staging.js" rules
```

## 2. Judge each candidate

For every candidate whose status is `pending`, decide one of three things.

**Promote it.** It is durable and specific: a preference or a convention about
how to work. How to ask questions, what to name things, which approach to
take, what to do first. Write the lesson so that a session which has never seen
the conversation would know what to do.

**Dismiss it.** It is not durable. An approval of one piece of work, a fact
about this repository, a question about the current state — those are about
this session, not about how to work. Dismiss them with a short reason.

**Refuse it.** It is a constraint that admits no exception: *never commit to
`main`*, *always run the tests before reporting done*. Those belong in a hook,
not in prose, because prose is a convention and a hook is a guarantee. Do not
write it as a rule. Dismiss it with a reason that says it wants a hook — a
candidate left waiting would be raised again at the next Orientation Command,
forever — and say so plainly in your report. That is the one the person most
needs to hear.

Promote at most five rules or skills in one run. The Staging Area is the blast
radius; a run that changes everything is a run nobody can review.

## 3. Write it: a skill, or a rule

A lesson becomes a **skill** by default, and a **rule** only when it must hold
in every session whatever the task is.

A skill is written to `~/.claude/skills/<slug>/SKILL.md` — how the person wants
to work on this machine — or `<project>/.claude/skills/<slug>/SKILL.md` — what
is true of this repository. Only its *description* is read in every session;
the body is read when a task calls for it. That is the difference that matters:
a rule is paid for in every session forever, a skill only in the session that
needs it.

A rule is written to `~/.claude/rules/<slug>.md` or
`<project>/.claude/rules/<slug>.md`, and is read at the start of every session,
whatever the task. It is for the few lessons that must always apply: how the
person wants to be asked things, what to do when they say stop. Keep them
short, and keep them few — the set that always applies is the one that grows
without bound.

Promotion may write to those four places and nowhere else: not the global
`CLAUDE.md`, not Claude Code's Auto Memory. The script enforces that; do not
work around it.

Write the text to a file first, then let the script place it. Write with the
Write tool, for example `/tmp/pungitore-lesson-nothing-is-sent-on-a-click.md`,
then:

```bash
"${CLAUDE_PLUGIN_ROOT}/scripts/staging.js" promote \
  --id a1b2c3#C3 --scope global --slug nothing-is-sent-on-a-click \
  --description "Confirm before anything sends: a click never sends" \
  --from /tmp/pungitore-lesson-nothing-is-sent-on-a-click.md
```

`--scope global` writes the global library, `--scope project` the project's.
The slug is lowercase and dashed. If the file already exists the script
refuses — read it first, and pass `--force` only when replacing it is the right
thing.

**The description is when to read the lesson**, not a summary of it, and it is
at most 60 characters — it is the only part every session pays for. "Confirm
before anything sends: a click never sends" says when; the body says what.

The body is one idea: a heading, and a sentence or two.

```markdown
# Nothing is sent on a click

An action that starts a session or sends a message opens a dialog first, with
the text editable, and only a deliberate send sends it.
```

For a rule, add `--as rule`:

```bash
"${CLAUDE_PLUGIN_ROOT}/scripts/staging.js" promote \
  --id a1b2c3#C4 --scope global --slug stop-stops-everything \
  --as rule \
  --from /tmp/pungitore-lesson-stop-stops-everything.md
```

A rule that only applies to some files carries a `paths` frontmatter field,
and `paths` is the only field Claude Code reads:

```bash
"${CLAUDE_PLUGIN_ROOT}/scripts/staging.js" promote \
  --id a1b2c3#C5 --scope project --slug run-the-typecheck \
  --as rule --paths "src/**/*.ts,tsconfig.json" \
  --from /tmp/pungitore-lesson-run-the-typecheck.md
```

The rule is then loaded only when a matching file is read or written, instead
of at the start of every session.

The skill library is bounded by the Curator, which counts how often each
learned skill was used and archives the ones that have been ignored for long
enough — archived, never deleted. It runs on its own; you do not have to
remember it.

## 4. Dismiss what is not durable

```bash
"${CLAUDE_PLUGIN_ROOT}/scripts/staging.js" dismiss --id a1b2c3#C6 \
  --reason "an approval of one piece of work"
```

## 5. Report

Close with one line: what was promoted and where it went, what was dismissed,
and anything you refused. If a candidate wanted a hook, name it — that is the
one the person most needs to hear.
