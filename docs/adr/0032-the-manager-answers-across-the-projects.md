# The Manager answers across the projects

We decided that a **Manager** — an agent in `pungitore-core`, reached through a
`/what-now` command — answers the question "what can I work on?" across every
project, and that it does so by reading the projects' to-do files, which are the
canonical truth (ADR-0005). The projects are the folders one level below a
configured root — a `projectsRoot` option in the plugin's own configuration —
and a folder counts as a project when it is a git repository or holds a
`TODO.md`. The answer is the five most recent projects, one line each, and every
line is a command to run rather than a description to act on.

It reads the repositories and nothing else. Herdr's quick to-dos are per-space
seeds that have not reached any repository yet, and the panel already shows
them; reading them too would give the answer a second source and break the
rule that the to-do file is the truth. It never injects itself into a session:
ADR-0007 says guidance is asked for, not pushed.

The Manager lives in `pungitore-core` rather than in a plugin of its own, so
the Plugin Set stays three plugins and the Manager stands next to the tool it
writes through. It writes only through the to-do tool, and only on the user's
word — a Hard Rule that admits no exception is a hook, and the to-do tool is
the one sanctioned writer of a to-do file.

The facts it reads are printed by a script in a fixed, machine-readable shape,
the way `workflow-state.sh` prints the facts behind the Workflow State. That
way the overnight scheduler, when it is built, reads the same ranked list
instead of asking a second time.
