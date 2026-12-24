# The star map replaces the repository list

We decided that the To-do tab's **This repository** section becomes a star
map: every open to-do of the repository the space shows is a star, and the
to-dos linked to each other sit together in a constellation box. The **Quick
to-dos** section stays below it as it was, because a quick to-do is a per-space
seed kept in Herdr and not part of the repository's file.

The map is laid out deterministically — the groups are the connected
components of the links, in the order the file keeps the items, and nothing
moves between redraws; the panel has no animation and no timers of its own.
Hovering a star shows the whole to-do at once, in a `HoverCard` with no delay,
the same way the Pungitore menu shows what a command does (ADR-0049). Clicking
a star picks it and opens an inline menu card under the map: **Send to chat**
opens the existing confirmation dialog; **Edit**, **Top**, **Bottom** and
**Drop** run the to-do tool's verbs on the repository's `TODO.md` — the panel
never writes the file itself (ADR-0005). A space on another machine cannot be
written from here, so its menu offers only Send and Close and says where the
space lives.
