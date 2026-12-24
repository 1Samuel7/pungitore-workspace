# The links live in the to-do file

We decided that the links between to-dos live inside `TODO.md` itself, as an
indented arrow line directly under the to-do it belongs to, naming the other
to-do by the text the file already holds:

    - [ ] The spec of the map
      → The first ticket

The link is undirected: the arrow records that the two to-dos need each other,
and linking either way is the same edge. The line carries no checkbox, so the
readers that look for to-do items — the Manager, `projects.sh`, the Herdr
mirror — ignore it without changing their parse. `TODO.md` is canonical
(ADR-0005) and the to-do tool is its one sanctioned writer, so the file stays
the single truth and there is no sidecar to drift behind an edit.

The to-do tool grew `link`, `unlink` and `edit` for it. `link` refuses a
partner that is not a to-do or the item itself and writes the line once;
`unlink` finds the link from either end. `top` and `bottom` carry an item's
link lines with it, `remove` takes the item's own links and any link that
points at it, and `edit` rewrites every arrow that named the old text. A link
to an item that is gone is dropped on removal rather than left dangling.
