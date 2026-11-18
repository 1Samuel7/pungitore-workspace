# The panel answers the space and not the poll

The panel reads the repository the shown space works in the moment the space
changes, and wears that space's colour. It used to read on a five-second
poll, so switching spaces left the panel showing the repository the person had
just left for up to five seconds — the read was timed to the file, not to the
space — and it drew the repository's name in the panel's own grey, so nothing
on screen said which space the block belonged to. Herdr redraws a mod when its
live data changes, so the panel now reads on that redraw and reads the colour
from the same `shared("space.colors")` the sidebar reads: the answer comes
with the question, and the block looks like the space it is about.
