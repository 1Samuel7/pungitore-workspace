# The sandbox lives in the wrapper, and it is Claude Code's own

A session started from a to-do now runs sandboxed: in a checkout of its own, on a
branch of its own, whose commands cannot write outside that checkout. The sandbox
was placed in the wrapper the session starts through and not in Herdr's session
runtime, because Herdr's core API has no method for a worktree or a container and
its worktree lives in a dialog a person types into, so isolating a session there
would have meant an upstream feature before any session could be isolated at all.
The wrapper turned out to be Claude Code's own machinery, which already had
everything the decision asked for: `--worktree` gives the session its checkout and
its branch, and a settings layer turns on the sandbox that bounds the session's
commands to that checkout. The flags are composed by one script that lives beside
the panel's confirmation dialog, and both paths that start a session — the
bridge's `herdr_start` and the dialog — ask that script for them, so the two
cannot drift apart. A folder that is not a git repository has no checkout to be
isolated in, and such a session runs the program as it is. The container was
deferred: the worktree is what a git project needs, and a container becomes the
answer only when the worktree stops being enough.
