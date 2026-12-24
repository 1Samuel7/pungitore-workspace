# The Manager reads the constellations

We decided that `projects.sh` prints the links between a project's open to-dos
as fixed `LINK: A => B` lines after its `TODO:` lines, one per undirected edge,
omitting links whose other end is done or not an open item. The Manager reads
them and keeps recency as the ranking (ADR-0033): a project still takes one
place among the five, and the links only group the work inside it — the
project's next to-do is named as before, and the open to-dos linked to it are
named under it with their own commands to mark done.

The links are the same fact the star map draws (ADR-0052), read from the same
file without a second source. A project that has no links answers exactly as
it did before, so the shape of the five lines does not change for the projects
that have no constellations yet.
