# The main-commit rule reads the command, not a pattern

The guard for "never commit to main" reads the Bash command line — the words, the
commands they form and the repository a commit names — and then asks git which branch
that repository is on, with `symbolic-ref`, so that a repository with no commits yet
still counts: its first commit would land on the branch it is waiting for. The branch
is read in the repository the command names, not in the directory the session happens
to be in, because those are two different repositories in the command `git -C /path
commit`. The reading lives in a small Python helper that uses the standard library's
`shlex`, because reading shell in shell is not something to hand-roll.

The alternative was a pattern over the line, and it was tried: it misses `git -C /path
commit`, where an option that takes its value as a separate word hides the subcommand,
and it matches the word commit in commands that do not commit at all. Its cheapness was
not worth either failure, and the failure that mattered was found in a live session,
where a commit reached main because the guard read the line wrongly rather than
because it was not there. The limits of the reading are stated rather than hidden — a
command run through `bash -c "..."` or inside `$(...)` is not read — because a rule
meant to prevent accidents is not a rule meant to stop a determined evader, and one
that pretends otherwise is worth less than one that says where it ends.
