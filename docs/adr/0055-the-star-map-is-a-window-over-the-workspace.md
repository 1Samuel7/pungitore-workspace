# The star map is a window over the workspace

We decided that the star map leaves the To-do panel and becomes a window of its
own over the workspace, opened from the panel's button, because a 368px column
could not hold a sky: two attempts at drawing the map inside the panel were
rejected, the first as a list of chips and the second as dots in a box. The
panel keeps what fits a column — the repository's next to-do, which opens in
the confirmation dialog, and the quick to-dos — and the window holds the whole
file: every open to-do a star, the ones that need each other in a constellation,
the done ones faint, with a camera the script drives and a card that acts on a
picked star through the to-do tool (send to the chat, edit, top, bottom, done,
drop, link and unlink). The backdrop and the stars' glow are SVG art shipped
with the mod, over a layer the script draws itself, so the map is whole even
when Herdr's image loader has not delivered. This replaces the panel face of
ADR-0052; the links in the to-do file, the to-do tool's verbs and the
Manager's reading of the constellations are unchanged.
