---
name: promote
description: Turn the statements captured at the end of past sessions into rules that future sessions read. Use when the Staging Area is not empty, or when asked to promote, learn or review what the Learning Loop captured.
effort: medium
allowed-tools: Bash, Read, Write
---

# Promote

The Learning Loop captures at the end of a session and promotes at the start of
the next one. Capture is a script and never uses a model. Promotion is where
judgement is needed, and it is yours.

A candidate becomes a rule only when it would change how you work in a *future*
session, in a way that is not already written down.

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
take, what to do first. Write the rule so that a session which has never seen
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

Promote at most five rules in one run. The Staging Area is the blast radius; a
run that changes everything is a run nobody can review.

## 3. Write the rule

Promotion may write to `~/.claude/rules/` — how the person wants to work on
this machine — and to `<project>/.claude/rules/` — what is true of this
repository. It may write to nowhere else: not the global `CLAUDE.md`, not
Claude Code's Auto Memory. The script enforces that; do not work around it.

Write the rule text to a file first, then let the script place it. Write with
the Write tool, for example `/tmp/pungitore-rule-interactive-questions.md`,
then:

```bash
"${CLAUDE_PLUGIN_ROOT}/scripts/staging.js" promote \
  --id a1b2c3#C3 --scope global --slug interactive-questions \
  --from /tmp/pungitore-rule-interactive-questions.md
```

`--scope global` writes `~/.claude/rules/<slug>.md`. `--scope project` writes
`<project>/.claude/rules/<slug>.md`. The slug is lowercase and dashed. If the
file already exists the script refuses — read it first, and pass `--force` only
when replacing it is the right thing.

A rule is one idea: a heading, and a sentence or two.

```markdown
# Interactive questions

Ask each question as a numbered choice, so the answer can be picked with the
keyboard rather than typed.
```

A rule that only applies to some files carries a `paths` frontmatter field,
and `paths` is the only field Claude Code reads:

```bash
"${CLAUDE_PLUGIN_ROOT}/scripts/staging.js" promote \
  --id a1b2c3#C4 --scope project --slug run-the-typecheck \
  --paths "src/**/*.ts,tsconfig.json" \
  --from /tmp/pungitore-rule-typecheck.md
```

The rule is then loaded only when a matching file is read or written, instead
of at the start of every session.

## 4. Dismiss what is not durable

```bash
"${CLAUDE_PLUGIN_ROOT}/scripts/staging.js" dismiss --id a1b2c3#C5 \
  --reason "an approval of one piece of work"
```

## 5. Report

Close with one line: what was promoted and where it went, what was dismissed,
and anything you refused. If a candidate wanted a hook, name it — that is the
one the person most needs to hear.
