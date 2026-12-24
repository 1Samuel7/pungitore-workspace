# The clone happens on the machine that will hold the space

A repository becomes a space, and a space belongs to a machine, so the clone
happens on the machine that will hold the space and not on the machine where
the panel happens to be drawn: the clone runs with that machine's own
credentials and lands in its own filesystem, and `space.new` is told which
machine to put it on. The clone lands in the projects root,
`~/Downloads/PROJECTS`, the same root the plugin's own projects script reads
and the one both of the person's machines already keep their work in, so a
cloned repository is a project like any other and is found by the same tools.
A repository that is already checked out on the target machine is opened
rather than cloned again, and it is found by its remote rather than by the name
of its folder: the folders do not carry the names of the repositories — one
machine holds `pungitore-workspace` in a folder called `PungitoreWorkspace` —
and looking by remote is one call that takes half a second, where looking by
name would clone a second copy of a repository the person already has. The
machine that is chosen is asked whether it is connected before anything is
attempted, so a machine that is asleep produces a sentence and not a wait.
