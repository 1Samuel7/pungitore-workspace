# The star map replaces the repository list

We decided that the To-do tab's **This repository** section becomes a 2D
star map: every open to-do of the repository the space shows is a star at a
point of its own in a night sky, the to-dos linked to each other sit in a
constellation with luminous threads joining them, and the finished to-dos and
a background field are dust. The **Quick to-dos** section stays below it as it
was, because a quick to-do is a per-space seed kept in Herdr and not part of
the repository's file.

The map is laid out deterministically — every point comes from a hash of the
to-do's text, linked groups get full rows of the sky with a hub in the middle
when there is one, unlinked stars are scattered by deterministic rejection
sampling, and nothing moves between redraws. The map is a fixed viewport with
its own camera: drag to pan, scroll or the toolbar to zoom, and a fit button
to recentre (ADR-0055).
Hovering a star shows the whole to-do at once, in a `HoverCard` with no delay,
the same way the Pungitore menu shows what a command does (ADR-0049). Clicking
a star picks it and opens an inline menu card under the map: **Send to chat**
opens the existing confirmation dialog; **Edit**, **Top**, **Bottom** and
**Drop** run the to-do tool's verbs on the repository's `TODO.md` — the panel
never writes the file itself (ADR-0005). A space on another machine cannot be
written from here, so its menu offers only Send and Close and says where the
space lives.
