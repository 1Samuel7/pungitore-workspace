# The pending count is published, and an Orientation Command closes the loop

The Learning Loop publishes how many candidates are waiting as a marker comment inside
its Staging Area; `pungitore-core`'s state script reads that number and prints it as a
fact, and `/start`, `/next` and `/status` run the promotion skill when the number is
above zero. The loop therefore closes without the person remembering to ask for it.
A candidate that is refused — one that wants to be a hook rather than a rule — is
dismissed rather than left waiting, because a candidate left pending is raised again at
every Orientation Command, forever.

The alternatives were a hook that nudges the model on every prompt, which ADR-0007
rules out and which would spend a process spawn per prompt to say something, and
loading the promotion skill to find out whether anything is waiting, which costs the
skill's context on every Orientation Command for nothing. Reading a fact costs one
line: the trigger is silent when there is nothing to do, and the person sees how many
lessons are waiting rather than a promotion that happened off screen. The seam between
the two plugins is the marker, not a shared directory — the Learning Loop publishes a
number and the core reads it, and neither knows where the other keeps its files
(ADR-0013).
