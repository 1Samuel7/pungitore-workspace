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
   (`~/.claude/plugins/cache/pungitore/<plugin>/<version>/`), so a change
   pushed without a version bump is never fetched: `claude plugin update`
   reports "already at the latest version" and stops. The bump goes on the
   branch, and lands with the merge.

The secrets rule has teeth too: `guard-no-secrets.sh` refuses to write or edit
a secret file. A secret that ever reaches a commit is erased from the history
at once, without asking.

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
