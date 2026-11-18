---
name: orientation
description: Derive the Workflow State from a repository's facts and name the single next action in the grill → to-spec → to-tickets → tdd → code-review → retro → learn lifecycle. Use when starting a session, asking what to do next, or asking where the work stands.
effort: medium
allowed-tools: Bash, Read, Glob, Grep
---

# Orientation

You turn facts into a Workflow State and one next action. The facts come from a
script. You do not guess them, and you do not invent work that is not there.

## 1. Get the facts

```bash
"${CLAUDE_PLUGIN_ROOT}/scripts/workflow-state.sh"
```

If that path does not expand, the plugin root is the directory holding this file's
parent (`SKILL.md` sits in `skills/orientation/`); the script is in `scripts/`
beside it.

The script prints flat `KEY: value` lines: the project root, the git branch and
whether the tree is dirty, the open items in `TODO.md`, which lifecycle artefacts
exist, what the verify command would be, and the GitHub issues if the repository
has a remote. If a line is missing, that fact is unknown — say so rather than
filling the gap.

## 2. Name the stage

The lifecycle is `grill → to-spec → to-tickets → tdd → code-review → retro → learn`.

| What the facts show | Stage | Stage command |
|---|---|---|
| a decision is still open | grill | `/mattpocock-skills:grilling` |
| no spec yet | to-spec | `/mattpocock-skills:to-spec` |
| no tickets yet | to-tickets | `/mattpocock-skills:to-tickets` |
| no test covers the work | tdd | `/mattpocock-skills:tdd` |
| the change is complete and green | code-review | `/mattpocock-skills:code-review` |
| the work is merged | retro | `/mattpocock-skills:retro` |
| a retro produced lessons | learn | `/pungitore-learning:promote` |

A stage is the thing that is **missing**, not the one already behind you: a
repository with a spec and no tickets is in `to-tickets`, because the spec is
done and the tickets are not.

More than one row can match. Pick the **earliest** one that is still open: work
flows in order, and the point of naming a stage is to say what to do first. If the
earliest open stage is not the one you would have guessed, say which evidence
points at it.

The stage comes from the artefacts, not from what the to-do item says it wants.
A to-do that reads like test work does not make the stage `tdd` when the tickets
are missing — the tickets come first, and the to-do is one of the tickets still
waiting to be written.

## 3. Name one next action

One action, not a menu. Name it as something the user can run:

- a command (`/mattpocock-skills:tdd`), or
- a specific edit (`add the `fail` case to `test/verify.sh``), or
- a question with an answer ("which of the two designs in ADR-0007 wins?").

Prefer the command form when a stage command applies — it moves the work forward
rather than describing it.

## Rules

- Never state a branch, issue number, file path or test result you did not see in
  the facts. If the script could not find it, say the script did not find it.
- If the state is genuinely ambiguous — two stages equally open, or no to-do at all
  in an empty repository — ask **one** question and stop. Do not list options.
- Say what is *not* known when it matters. "No verify command is configured in this
  repository" is more useful than silence.
- Do not restate the lifecycle table. The user knows it.
