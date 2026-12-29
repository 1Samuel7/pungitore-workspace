# The dialog says what it did, and the clone says how far it has come

The dialog used to close as soon as the space was made and say nothing at
all, so a repository opened on the other machine left the person with no way
of telling whether it had worked: the space appears on a screen they are not
looking at, and the window that could have told them was already gone. The
dialog now stays open and says what it did — "Listo: jesus-game abierto en
desktop" — and the person closes it themselves. A clone used to be one call
that took as long as the repository was big, with the verb frozen on
"Clonando…" and no way to tell a slow clone from a stuck one; the clone is now
asked for in a task of its own, and the dialog watches how far it has come
while it runs — the size of what has been written against the size of the
repository, which GitHub reports, drawn as a bar under the row, and the seconds
that have gone by when the repository is too small for a bar to mean anything.
The clone is not left to itself in the background: a process that outlives
the command that began it dies with it on the other machine, where the command
runs through the core, and a clone that dies half-way is worse than no clone
at all. The exit code the clone leaves is what says whether it worked, and
not the bar: a bar is a picture of the work, and a picture is not the truth.
