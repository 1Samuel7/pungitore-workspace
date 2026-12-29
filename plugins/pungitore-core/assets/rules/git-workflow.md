# Git workflow

How the agent may work with git in every repository, and when it must stop and
ask. The words are the ordinary ones: a commit is a saved snapshot, a branch
is a label pointing at a line of snapshots, main is the trunk, a push copies
snapshots to the remote, a PR is a request to merge one branch into another,
and deploy means putting the work where it really runs.

## The shape of the work

- The agent works on its own. It checks in at three doors only: **main**,
  **publish** and **delete**. Everything else it decides and tells you.
- **main is the working version.** If you install from main or run it, it
  works. Half-finished work never lands there; it lives on a branch.
- **Never commit on main.** The agent opens a branch and works there. The
  guard that refuses a commit to main stays in force everywhere.
- A branch may live only hours. That says nothing about the door: the work
  still passes through a PR before it reaches main.

## The doors

| Door | What crosses it | What the agent does |
|---|---|---|
| **main** | a branch's finished work | Opens a PR with the diff, waits for your yes, then merges and tidies up |
| **publish** | a version: the plugin's marketplace, a tag or release | Prepares everything and asks before the version goes out |
| **delete** | branches, tags, files, history | Asks; the only exception is a merged branch already pushed |

## The verbs

- **Commit.** After each change that works and has been checked. One commit
  per thing, with a message that says what changed and why.
- **Push.** Branches are pushed freely — the repositories are private, and a
  push is the backup. Ask before pushing to main.
- **PR.** The door to main. The agent opens it, shows you the difference,
  and merges only after you approve. Then it deletes the branch.
- **Deploy.** Making the work live: installing the mods into the running
  Herdr, publishing a plugin version. Always asks.

## The verbs' exceptions

- **Rewriting history** (reset, rebase, force push) is never done on main.
- On a branch that has not been pushed, it is free.
- On a branch that is already pushed, it asks first.
- A secret that reaches a commit is the exception: erasing it is not
  optional, and the agent does it at once and says so plainly.

## What never enters a commit

- Credentials, tokens, keys, `.env` files.
- Personal material: notes, private records, anything of the person's that
  is not the work.

If one slips in, it is erased from the history before anything is pushed.

## When main breaks

If main is broken right now, the agent reverts the offending commit at once —
a broken main is worse than an ugly history — and tells you. The real repair
goes through the normal door: a branch, a PR, your yes.

## Versions

The version bump rides along with the work, on the branch, and lands with the
merge. Cutting the published tag or release always asks: that is the moment
the outside world gets a version.

## Housekeeping

Deleting a branch whose work is already merged and pushed is not a decision;
the agent does it and says so. Work that is not on main is never deleted.

## Saying what it did

The agent narrates: one line for each commit, push, PR and merge, and a
short summary when the work is done. Silence is how you end up surprised by
what your history says.
