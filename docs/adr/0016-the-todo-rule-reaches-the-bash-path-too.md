# The to-do rule reaches the Bash path too

The rule that `TODO.md` changes only through the To-do Tool is enforced on both paths a
file can be written: the `Write` and `Edit` tools, and a Bash command. On the Bash path
the guard reads the command line the way the main-commit guard reads it — the words, the
commands they form, and the file each write names — and denies a command that writes
`TODO.md`: a redirection, `tee`, `sed -i`, `cp`, `mv`, `rm`, `truncate`, and the two git
commands that name a path they write. Reading `TODO.md` is not writing it, so `grep`,
`cat` and a commit whose message mentions it are left alone, and the To-do Tool itself is
left alone because it writes the file from inside a script the guard never sees.

The alternative was to deny any command that mentioned `TODO.md` at all, and it was
rejected for the same reason the commit rule stopped matching a pattern: it would block
`grep TODO.md` and `git commit -m "update TODO.md"`, and a rule that blocks legitimate
work is worse than no rule. The limits of the reading are stated rather than hidden — a
command whose effect depends on what is on disk, such as `git checkout .`, or a script
that writes the file from inside itself, is not judged — because the rule is on what the
line names, not on what it would do. The reading lives in `_todo_writes.py`, beside
`_git_commits.py` and the `_shell.py` both of them share, because reading shell in shell
is not something to hand-roll.
