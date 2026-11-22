# Git workflow

The policy that governs every commit, push, branch, pull request and release
in this repository is a global rule, not a habit of the agent:

- `~/.claude/rules/git-workflow.md` — the rules themselves.

Read it before touching git here. It is short, and it is written for a person
who does not work with git every day: what a commit is, what a branch is, what
a pull request is, and when each of them may happen without asking.

## What is specific to this repository

Two rules from that policy are enforced here in code, because a rule that
admits no exception is a hook and not a sentence:

1. **Never commit on `main`.** The hook `plugins/pungitore-core/scripts/guard-no-main-commit.sh`
   refuses the commit and says why. A branch is opened first, always, even for
   a one-line fix.
2. **A change that should reach the installed plugin rides a version bump.**
   The install cache is keyed by version
   (`~/.claude/plugins/cache/pungitore-workspace/<plugin>/<version>/`), so a
   change pushed without a version bump is never fetched: `claude plugin update`
   reports "already at the latest version" and stops. The bump goes on the
   branch, and lands with the merge.

The secrets rule has teeth too: `guard-no-secrets.sh` refuses to write or edit
a secret file. A secret that ever reaches a commit is erased from the history
at once, without asking.

## The two halves

This repository holds the two halves of the same project: the Claude Code
plugin marketplace, and the Herdr setup (the mods, the layout, the themes, the
keys and the settings). They are versioned together, so a rule that was true
of one of them is true of both:

- **The `pungitore-` mods are not copied.** Their source of truth is
  `plugins/pungitore-herdr/mods/` in this repository, and there is nowhere
  else for it to live. A change to one of them is made here, once.
- **A change to a mod has to be checked before it is committed.**
  `herdr-app check plugins/pungitore-herdr/mods/<name>` has to pass, and the
  recipe of the mod has to describe what the mod now does. The recipe is the
  contract: another agent builds the mod from it.
- **The Herdr setup and the plugins are installed from the same files.** The
  root `install.sh` and the plugin's own installer read the same `mods/` and
  `workspace/` directories, so the two paths cannot drift apart.

## The doors, here

- **main** — the pull request is the door. The agent opens it with the diff,
  shows it, and merges only after you say yes. Then it deletes the branch.
- **publish** — the plugin version going out to the marketplace. The agent
  prepares everything and asks before the version is published.
- **delete** — branches, tags, files, history. The agent asks; the one
  exception is a branch whose work is already merged and pushed.

## Naming

- A branch says what it is for: `feat/todo-panel`, `fix/lesson-count`,
  `docs/glossary`.
- A commit says what changed and why, in one line and a paragraph if the
  reason is not obvious.
- A pull request says what it changes and how it was verified.
