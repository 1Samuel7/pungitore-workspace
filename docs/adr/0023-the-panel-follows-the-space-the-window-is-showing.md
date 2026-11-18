# The panel follows the space the window is showing

The panel showed every repository in every space, and read each one's `TODO.md`
from the space's folder. A space's folder is where its *next* terminal starts,
not where its work is, so a space renamed to one repository while its terminal
sat in another pointed at the wrong one: the panel mirrored a repository nobody
was in, and the space the person was actually looking at showed nothing at
all. The panel now shows one repository — the one the shown space works in —
and takes its folder from the terminal in that space, walking up to the
nearest `TODO.md`, so the mirror follows the work instead of a label that has
drifted. The repository's `TODO.md` stays canonical (ADR-0005); what changed is
which repository the mirror shows, and the click on a to-do now asks before it
starts a session.
