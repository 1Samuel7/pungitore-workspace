# Herdr Pungitore menu

The **Pungitore** panel: the fifth tab of the right-hand column, next to
Modelos. It is a menu of the setup's own commands and of Matt Pocock's skills,
each one a button: the pointer resting on it says what the command does, and
a click writes the command into the terminal in front — **without sending it**.

**What you see:**

- The panel fills the right-hand column (368px in this layout), on a
  `theme().surface` background, padded 8px, and scrolls with a scrollbar.
- One word at the top, "Pungitore", in 12.5px semibold `theme().foreground`.
- Under it the hint, in 10.5px `theme().muted`: a click writes the command
  into the terminal and does not send it.
- Then the groups. Each group is a title in 11px semibold `theme().dim`, a
  note of its own in 10px `theme().muted`, and the items.
- Each item is a chip 26px high: the short name on the left in 11.5px
  `theme().foreground`, the exact invocation on the right in 10px
  `theme().muted`, on a `theme().chrome` background with a hairline border.
- The groups are: **Orientación** (the core plugin's three orientation
  commands and `what-now`, the Manager's answer across the projects),
  **El workflow** (the `update` command, which brings the installed workflow
  up to the version the repository offers), **El puente a Herdr** (the bridge's
  three commands), **Matt Pocock: el flujo** (the seven skills of the cycle)
  and **Matt Pocock: las herramientas** (the thirteen that stand on their
  own).

**How it behaves:**

- **Opening.** The person clicks "Pungitore" in the tab strip of the tab bar,
  the same strip that carries Files, Changes, To-dos and Modelos. The panel is
  the fifth child of the `panel-body` stack, so it is shown and hidden with the
  others and remembered per space.
- **The menu.** It is read from the mod's own folder, `mods/herdr-pungitore/menu.json`
  in Herdr's app home — the copy that travels with the mod, so the tab is never
  empty, with or without a checkout of the repository (ADR-0046). The file is
  read again every ten seconds, so an edit is picked up without a restart of
  Herdr.
  - The file is JSON: a `hint`, and `groups`. Each group has an `id`, a
    `title`, a `note` and its `items`; each item has an `id`, a `label`, the
    `text` that gets written, and the `tip` that says what it does.
  - A group or an item with `"visible": false` is one that is not shown: the
    rules and the Learning Loop are in the file, ready to come back, but they
    are not on the panel for now.
- **The description shows at once, to the left.** It is a `HoverCard` with
  `open_delay(0)`, `close_delay(0)` and `anchor("right_center")`, not the
  shell's `tooltip`, because the shell's tooltip waits half a second before it
  shows and a menu is for moving through quickly. The card is pinned to the
  left of its button: the panel lives on the right of the window, and a card
  above or below would cover the next button before the pointer reaches it.
- **The click.** It writes the command into the terminal in front and does not
  send it (ADR-0048). Herdr has no command that types into a terminal without
  pressing Enter, so the text goes through the clipboard and a paste: the
  terminal takes it the way a paste arrives — in its own input, with nothing
  sent, so what is written after it goes in the same way. The clipboard keeps
  the command too, so it can be pasted somewhere else.
- **No terminal, no write.** With no terminal with the focus, the click says
  so and writes nothing.
- **What the menu does not carry.** The rules and the Learning Loop are left
  out for now, and the menu says nothing about the keys: Herdr's own help
  shows them, and a second copy would be a second truth about them.

**Built from:**

- **The layout.** `workspace/layouts/herdr.json`: the `panel-body` stack gains a
  fifth child, `pungitore`, whose content is the `herdr-pungitore` mod.

  ```
  root (row, background canvas, divider 1px border, titlebar none)
  ├── sidebar (column, 268px, min 44, max 480, background chrome, resizable false)
  │   ├── brand (block, mod workspace-chrome, 46px, window_drag)
  │   ├── sidebar-lists (column)
  │   │   └── spaces (block, mod herdr-spaces, weight 1, min 90)
  │   ├── dock (block, mod herdr-dock, 70px)
  │   └── sidebar-footer (block, mod workspace-chrome, props footer, 69px)
  ├── work (column, resizable false)
  │   ├── tabs (block, mod herdr-tabs, 42px, window_drag)
  │   ├── work-body (row, padding 8, gap 8)
  │   │   ├── main (block, tab active, pane header herdr-pane 30px top, focus #d9649a)
  │   │   └── panel (column, 368px, min 280, max 900, hidden)
  │   │       └── panel-body (stack, active files)
  │   │           ├── files (block, mod files)
  │   │           ├── changes (block, mod changes)
  │   │           ├── todos (block, mod pungitore-panel)
  │   │           ├── models (block, mod herdr-models)
  │   │           └── pungitore (block, mod herdr-pungitore)
  │   └── status (block, mod workspace-status, 28px)
  ```

- **The mod itself.** `mods/herdr-pungitore/main.js` and `mods/herdr-pungitore/mod.json`,
  which is `{ "place": "none", "title": "Pungitore", "size": 320 }` — `"place":
  "none"` means the mod appears only where the layout puts it, here as the
  fifth child of the panel stack.
- **The menu.** `mods/herdr-pungitore/menu.json`: the commands, the skills and
  the tips, in five groups and two that are not shown yet, including the
  Manager's `what-now` command in the Orientación group.
- **The tab strip.** `mods/herdr-tabs/main.js` draws the button: the `enabled`
  list now always carries "pungitore", the way it always carried "todos" and
  "models", and the button is `panelButton("pungitore", "Pungitore",
  "mods/herdr-pungitore/pungitore.svg")`.
- **`herdr` functions it calls.** `theme()`, `appHome()`, `checking()`,
  `readTextFile()`, `focused()`, `run()`, `notify()`, and `cx.write_to_clipboard()`.
- **`gpui-base` pieces it calls.** `h_flex`, `v_flex`, and `HoverCard` (the
  instant description of each item).
- **Its own pseudo-commands** — none: the tab only shows the menu.
- **Its art.** `mods/herdr-pungitore/pungitore.svg`: the ⌘ glyph in the lucide
  style the other glyphs use, tinted with the text colour.

**Watch out:**

- **The menu is a file, not a setting.** It travels with the mod and
  `install-setup.sh` copies it into Herdr's app home; the panel reads that
  copy and never a checkout, so an edit to the menu in the repository does
  not reach the panel until the setup is installed again.
- **The menu names what it offers.** The plugin names, the command names and
  the skill names in it can go stale while the panel keeps showing them; the
  suite in the Herdr Bridge plugin's scripts (`scripts/test-mod.mjs`) is what
  holds the menu honest, checking every name it uses against the repository's
  own inventory and against the installed plugin (ADR-0047).
- **The panel is a child of the stack, not a tab of its own.** It is shown and
  hidden with the other four, and the choice is remembered per space.
- **The menu is short on purpose.** A menu that grows into a catalogue stops
  being a menu; the skills that are not here are one command away.

**Done when:**

- `herdr-app check ~/.config/herdr-app/mods/herdr-pungitore` exits 0 with "check
  passed".
- The tab strip carries a "Pungitore" button next to Files, Changes, To-dos and
  Modelos, and clicking it shows the menu: a word at the top, the hint, the
  groups with their items.
- Every item says what it does when the pointer rests on it — with no delay — and clicking it
  writes the command into the terminal in front without sending it.
- The menu is read from the mod's own folder in Herdr's app home, in Spanish,
  with no checkout of the repository on the machine.
- The suite checks the names the menu uses against the repository's own
  inventory and against the installed plugin: a plugin renamed, a command
  moved, a skill gone or a count that changed makes the suite red (ADR-0047).
