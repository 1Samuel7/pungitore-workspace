# The work of a click goes on in a task of its own

The "Abrir" button of the repository picker used to do its work in the click's
own handler: it awaited the script that finds the repository, and then awaited
the script that clones it, and the dialog said "Abriendo…" for ten minutes
without anything happening. The reason was the context: a click's context is
good while the click lasts, and the work behind the button waits on scripts
that take seconds, so the work stopped in the middle of it — the dialog showed
the verb, the button did nothing, and the only sign was a red message when the
call gave up. Every click that waits now goes on in a task of its own, with
`cx.spawn`, which is the way Herdr's own manual says a callback that waits
should be written; the same goes for the reading of the list at start-up and
for the reading that follows a change of machine. A context belongs to the
moment that made it, and work that outlives the moment needs one of its own.
