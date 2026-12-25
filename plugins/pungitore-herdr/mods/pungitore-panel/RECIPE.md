# Pungitore panel

The **To-dos** panel: the third tab of the right-hand column, next to Files and
Changes. It shows the to-dos of the space the window is showing, in two lists.

**This repository** is the star map of the open to-dos of the repository the
space works in, mirrored from its `TODO.md` — the truth the agent works from:
every open to-do is a star in a navigable 2D night sky, and the to-dos that
link to each other sit together in a constellation (ADR-0052, ADR-0055).
**Quick to-dos** are the ones you type by hand, kept by Herdr and not written
into the repository: a session refines one of them and writes the deeper to-do
into `TODO.md`.

Hovering a star says the whole of the to-do at once. Clicking a star opens its
menu — send it to the chat in the confirmation dialog, edit it, drop it, or
move it to the top or bottom of the priority through the to-do tool. Clicking a
quick to-do opens the confirmation dialog too, where it can be read and changed
before it goes out as the first message of a new session.

![Pungitore panel](preview.png)

**What you see:**

- The panel fills the right-hand column (368px in this layout), on a
  `theme().surface` background, padded 8px, with the blocks 2px apart. It
  scrolls with a scrollbar.
- One word at the top, "To-dos", in 12.5px semibold `theme().foreground`.
- **This repository** — a heading of that name in 12.5px semibold
  `theme().foreground`. Under it, the repository the shown space works in: an
  8px square chip in the colour the space wears in the sidebar, then the
  repository's name — the last path segment of its folder — in 12px semibold in
  that same colour, truncated. To its right, the branch in 10.5px
  `theme().dim`, when Herdr knows one.
- Then one line per agent working in that space: a 7px round dot in the
  agent's status colour, and the status word followed by the agent's title
  (`working — Writing the eval suites`), in 11px `theme().muted`, truncated.
  The dot is green `#3fae6a` for working, amber for blocked, blue for done and
  grey for idle; an unknown status falls back to `theme().dim`, and an agent
  reported as `error` is drawn in the blocked colour.
- Then the **star map**: a fixed 336px-high viewport (352px wide) with 12px
  rounded corners, a 1px `theme().border` border, `theme().background`
  underneath a painted `theme().surface` → `theme().background` linear
  gradient, two very soft nebula clouds in `theme().accent` (0.055 and 0.035
  opacity) and no overflow. The world is 340px wide and as tall as its stars
  need; the camera maps a world point to the viewport as `world * zoom + pan`,
  fits the whole sky when the repository changes, keeps the centre fixed on
  zoom, and clamps zoom to 62%–220%.
  - **Stars.** A star is `mods/pungitore-panel/star.svg` — the four-point
    sparkle — 19px in `theme().accent` for the next to-do and 13px in
    `theme().foreground` for the rest, centred in a 26px (next) or 20px box
    with three concentric glow halos (66/36/20px for the next, 46/25/14px for
    the others, in the star's tint at 0.05–0.30 opacity). The next to-do has
    two thin `theme().accent` pulse rings (44px and 64px, looping opacity
    0.42→0.04 over 2.8s and 0.22→0.02 over 3.8s, ease-in-out) and, like the
    selected star, two cross rays at 0.32 opacity; the selected star carries a
    1px `theme().accent` ring.
  - **Labels.** Under (or above, when `labelPos` is above) each star, its name:
    up to 34 characters, or `head…tail` when longer, 9.5px medium, centred in
    a 96px box, in `theme().foreground` for the next/selected star and
    `theme().muted` for the rest.
  - **Constellations.** Linked to-dos form one group, each taking a full row
    of the sky: the hub (a star linked to all the others, when one exists) in
    the middle and the rest on an ellipse of radius `min(82, 50 + 7·√n)`,
    labels on the side away from the centre. Each group has three halos
    (radius, 0.62r and 0.36r; the largest breathing opacity 0.03→0.085 over
    4.2s+) and a faint 1px boundary ring at 0.09 opacity.
  - **Threads.** Every link is painted over the whole canvas with
    `window.paint_path` in three strokes of `theme().accent`: 8px at 0.06
    opacity, 3px at 0.16, and a crisp 1px at 0.70.
  - **Scatter field.** Unlinked stars are placed by deterministic rejection
    sampling in 54..286px across, at least 74px apart, with labels below.
  - **Dust.** Up to 60 finished to-dos are dim embers (1.4–3px, `theme().dim`,
    0.14–0.36 opacity) and 48 background stars (0.8–2.1px, `theme().muted`,
    0.06–0.24 opacity); every sixth background grain loops its opacity
    gently (2.2–4.1s).
  - **HUD.** Top-left: a chip 22px tall, rounded 7px, `theme().chrome` with a
    1px border and 0.92 opacity, holding the sparkle icon and the count —
    **"7 stars · 1 constellation"**. Bottom-left: the 9px `theme().dim` hint
    **"drag to pan · scroll to zoom"**. Bottom-right: a 28px-high rounded
    10px toolbar (`theme().chrome`, border, `shadow_lg`) with the 24px
    **Zoom out** (minus.svg), the zoom percentage in a 36px box, **Zoom in**
    (plus.svg), a 1px divider and **Fit the sky** (fit.svg); each button is
    rounded 7px, `theme().muted`, hover `theme().hover` and `foreground`, with
    a 140ms opacity transition and a tooltip.
- `N done` in 10.5px `theme().dim` under the map when its `TODO.md` has ticked
  boxes.
- **Quick to-dos** — a second heading, in 12.5px semibold `theme().foreground`,
  with "yours, kept in Herdr" in 10.5px `theme().dim` at the right. Under it:
  - one row per quick to-do, at least 28px tall, 8px of side padding, rounded
    6px, turning `theme().hover` under the pointer. At the left a 16px box
    holding an 11px square with 3px corners and a 1px border: empty and
    `theme().border` when the to-do is open, filled with `theme().done` and
    carrying an 8px check when it is done. Then the text, 11.5px,
    `theme().foreground`, or `theme().dim` when the to-do is done. At the
    right a 18px `✕` at half opacity, which takes the blocked colour under the
    pointer.
  - when there are none, the line "None yet — write one below." in 11px
    `theme().dim`.
  - and a field, 30px tall, rounded 8px, with a 1px border in `theme().input`
    (in `theme().accent` while it has the focus), holding an input with the
    placeholder "Add a to-do…".

**How it behaves:**

- **The panel follows the space the window is showing.** It is one repository,
  not a list: the space Herdr has selected, and the repository that space's
  terminal is working in. Switching spaces in the sidebar switches what the
  panel shows.
- **The repository is where the work is, not where the space was made.** A
  space's own folder is where its *next* terminal starts, which goes stale as
  soon as a terminal moves, so the panel takes the folder from the terminal in
  the shown space — the focused one — and walks up from there to the nearest
  `TODO.md`, so a terminal sitting in `src/` still finds the repository's.
- **The repository's `TODO.md` is canonical.** This panel only mirrors it, and
  it reads the file itself, with the space's machine as the `on` host, so a
  repository on another machine is read over there. The mirror cannot drift
  from the truth. An open to-do is a line matching `-` or `*`, then `[ ]`, then
  the text; a ticked line (`[x]` or `[X]`) counts towards the "done" total.
- **A switch of space is read at once.** Herdr redraws the mod when its live
  data changes, and the panel reads the new repository on that redraw: one
  file read, not the wait for the next poll. It says "reading…" while it is
  read, and the to-dos of the repository it just left are gone, so a click
  cannot start a session in the wrong one.
- **Every five seconds the panel re-reads the repository and redraws.** A
  change to a `TODO.md` shows up within five seconds, with no reload and no
  keypress.
- **Quick to-dos belong to one space.** They are written under the space's own
  id, so two spaces have two lists, and the list follows the space the panel
  is showing. They are kept in the shared key `herdr.notes` — the store the
  notes dialog used, which is why what was written there before is still here.
- **A quick to-do is a seed, not an order.** It stays in Herdr; it is not
  written into `TODO.md`. The dialog says so when the to-do is opened: "The
  session refines this to-do and writes it into this repository's TODO.md."
- **The box ticks, the text opens, the `✕` drops.** Clicking the small box
  marks the to-do done (or not); clicking the text opens it in the dialog;
  clicking the `✕` removes it. Nothing is sent by any of them.
- **Typing a new to-do and pressing Enter adds it to the space's list.** The
  field takes the keyboard while it has the focus, and Esc gives it back.
- **A star is picked, then its menu acts on it.** Clicking a star selects it
  and opens the inline menu card under the map; closing the menu clears the
  selection. **Send to chat** opens the `pungitore-confirm` dialog — a 520x260
  one, over the window — with the to-do already written in the box, the
  repository's name in the line above it, and a Send and a Cancel button. The
  text can be changed there; Enter sends it, Esc or Cancel sends nothing.
  Sending it starts `claude` in that space, in that repository's folder, with
  the text as the agent's first message, and a notification names the
  repository and repeats the message.
- **Edit, Top, Bottom and Drop write through the to-do tool.** They run
  `bash <newest pungitore-core>/scripts/todo.sh --project <repository> <verb>`
  with `edit "<old>" "<new>"`, `top "<text>"`, `bottom "<text>"` or
  `remove "<text>"`, wait for it, and re-read `TODO.md`; a refusal is shown in
  the menu card in `theme().blocked` and leaves the menu open. In an edit the
  field is prefilled with the to-do; Save is a no-op when the text is empty or
  unchanged.
- **A space on another machine is read, not written.** The map is read from
  the space's machine over Herdr; its menu offers only **Send to chat** and
  **Close**, with a line saying the space lives on that machine, because the
  to-do tool can only write the machine the panel is on.
- **The links are indented arrow lines.** A line matching
  `^\s+→\s+(.*\S)\s*$` directly under a to-do belongs to it; both to-dos must
  be open in the file for the edge to appear. Links are undirected
  (ADR-0051); the constellations are the connected groups.
- **The sky is deterministic; the motion is native and quiet.** Every point
  comes from an FNV-1a hash of the to-do's text and a salt, so the same
  `TODO.md` always paints the same sky. No script timer drives the map: the
  pulse rings, constellation halos and twinkling grains are GPUI `loop`
  animations on opacity, and the buttons use a `transition` on opacity.
- **The camera.** Dragging the map with the left button pans it (a drag over
  4px suppresses the click on a star); the wheel zooms around the viewport
  centre and stops propagation so the panel does not scroll under the
  pointer; minus and plus zoom by 0.8× and 1.25×; Fit recomputes the fit
  camera for the current sky. A new repository or a changed sky resets the
  camera to fit.
- **The first open to-do is the next action.** Its `✦` is in `theme().accent`
  and its text in `theme().foreground`; the others are dimmer. It is a
  marker, not a filter: every star can be picked.
- **The panel reads what Herdr knows about the space:** its folder, its branch
  and its agents. It never asks git anything itself.
- **The colour is the space's own.** It comes from `shared("space.colors")`,
  the same map the sidebar, the tab bar and the picker read, so the panel and
  the sidebar agree on which space is which. The names map to the same hexes
  they do there: `ansi6` is `#22a99a`, `ansi3` `#e3814f`, `ansi4` `#5b8def`,
  `ansi5` `#8b7cf6`, `ansi2` `#3fae6a`, `ansi1` `#d9649a`.

**Built from:**

- The layout's node tree. `layouts/herdr.json` is a root row with two children:
  the 268px `sidebar` column and the `work` column. Inside the work area's
  row sits the `panel` column (368px, min 280, max 900, hidden), and its
  `panel-body` is a **stack** of three blocks: `files` (Herdr's own), `changes`
  (Herdr's own) and `todos` — this mod. The stack shows one child at a time,
  and the tab bar's buttons choose which: "Files", "Changes" and "To-dos".
- The mod itself: `mods/pungitore-panel/main.js`, default-exporting a class
  extending `View`, with `mod.json` as
  `{"place": "none", "title": "To-dos", "size": 320}`. `"place": "none"`
  because the layout places it, not the mod; the size is the fallback for a
  layout that gives the block none.
- The `herdr` functions it calls: `spaces()` for the spaces and the one
  is shown, `focused()` and `panes()` for the folder the work is in, `agents()`
  for the agents in the space, `readTextFile()` to read the `TODO.md`,
  `shared("space.colors")` for the colour of the space, `shared("herdr.notes")`
  for the quick to-dos, `setShared()` to write them, `openOverlay()` to open
  the confirmation dialog, `exec()` to run the to-do tool, `theme()` for the
  colours, and `checking()` to stand down during `herdr-app check`.
- The gpui pieces it uses: `InputState.new({value, placeholder})` and
  `Input.new(state)` from `gpui-base` for the quick field and the edit field,
  `HoverCard` for the star's description, `PathBuilder` and `Background` from
  `gpui-kit` with `window.paint_path` for the gradient sky and the luminous
  threads, absolute positioning (`div().absolute().left(x).top(y)`) for every
  star and grain of dust, a focus handle with `track_focus` for the keyboard,
  and `cx.timer.every(5000, …)` for the poll.
- The to-do tool is found the way the Learning Loop's script is: under
  `~/.claude/plugins/cache/pungitore-workspace/pungitore-core/<version>/scripts/todo.sh`,
  the newest installed version, with `fs.exists`.
- The dialog it opens is a mod of its own: `mods/pungitore-confirm`.
- Its art: the shipped `mods/workspace-chrome/check.svg` and `x.svg`, and the
  drawn marks: the `▶` and `·` markers are text, the status dot is a 7px
  rounded box, the tick box is an 11px rounded square with a 1px border.

**Watch out:**

- **The waiting count is not here.** The candidate lessons the Learning Loop is
  waiting for are counted by the dock and listed in its popup — a fact about
  this machine, not about one space. This panel is about the space in front.
- **The repository's name is its folder's last segment.** A space called
  something else, or a repository whose folder is named something else, shows
  the folder.
- **The to-do text is the `TODO.md` line with the box stripped.** The regex
  allows leading whitespace, so an indented sub-item counts as a top-level
  open to-do and takes a slot of its own. A line written as `[ ]` with no `-`
  or `*` in front is not seen at all.
- **Every open to-do is drawn.** There is no cut-off: the map shows all of
  them, in file order, with the panel scrolling when they do not fit.
- **The to-do is a proposal, not an order.** Nothing is sent until the dialog
  is sent, and the text that goes out is the edited one, not the one in
  `TODO.md`. `TODO.md` is never rewritten: what is sent is not ticked off
  there.
- **Sending starts `claude`**, not whatever agent the space uses, and it
  starts it in the space's folder. The dialog is the only confirmation; after
  it, the session is a tab like any other, and closing it is on you.
- **The branch is Herdr's, not git's:** no branch, nothing shown.
- **The panel writes `TODO.md` only through the to-do tool.** Edit, Top,
  Bottom and Drop call `todo.sh`, never the file; marking a to-do done is still
  a command in the answer or a chat message. A quick to-do's tick is the
  panel's own, in Herdr's store, and says nothing about the repository.
- **A remote space cannot be written from here.** The to-do tool runs on this
  machine; on another machine the menu keeps the actions in the chat.
- **The map has no physics.** Nothing moves between redraws, and there are no
  timers of its own: the map follows the every-five-seconds read of `TODO.md`.
- **The quick to-dos share the old notes store.** The key `herdr.notes` still
  holds a `global` list, which the panel does not show: the two lines that
  used to be seeded there ("Easier integration with 'matt's skills'" and
  "Easier integration with 'wayfinder starmap'") are still in the store and
  invisible. The key was kept rather than replaced so that what was written
  there before is not lost.

**Done when:**

- The space the window is showing has its repository's name, its branch when
  Herdr knows one, and its first open to-do as the first `▶` line.
- Switching spaces switches what the panel shows, and a terminal sitting
  below the repository's root still finds the repository's `TODO.md`.
- The block wears the colour of the space it shows: the chip and the
  repository's name are in the colour that space has in the sidebar.
- Clicking that line opens a dialog with the to-do in an editable box, the
  repository's name above it, and a Send and a Cancel button; nothing starts
  until it is sent.
- Sending it opens a new tab in that space running `claude` in that folder,
  with the edited text as its first message, and a notification names the
  repository and repeats the message. Esc or Cancel starts nothing.
- A repository with seven or more open to-dos shows six of them and "+1 more".
- A repository whose `TODO.md` has ticked boxes as well as open ones shows
  "N done" under its open to-dos.
- An agent working in that space shows its status word and title under the
  repository name, with the dot in that status's colour.
- Editing the repository's `TODO.md` while the panel is open changes what the
  panel shows within five seconds, with no reload.
- Linked open to-dos are drawn as one constellation: a halo of its own,
  luminous threads joining the stars, and labels around the centre; unlinked
  to-dos are scattered over the field below; done to-dos and background stars
  are dust; hovering a star shows the whole to-do at once.
- Clicking a star opens its menu card, not the confirmation dialog; Send opens
  the dialog with the to-do; Edit, Top, Bottom and Drop run `todo.sh` with the
  matching verb and re-read the file; Close clears the menu.
- The map opens fitted to the viewport, drag pans it, wheel and the toolbar
  zoom it (the percentage follows), Fit recentres it; the next star pulses and
  a few dust grains twinkle without re-rendering the view.
- A space on another machine shows the map but offers only Send and Close in
  the menu, with the line naming the machine.
- Typing a to-do in the field and pressing Enter puts it in the list under
  "Quick to-dos"; clicking its box ticks it and clicking the `✕` takes it
  away; switching to another space and back shows the same list.
- Clicking a quick to-do opens the dialog with the hint "The session refines
  this to-do and writes it into this repository's TODO.md." under the text.
