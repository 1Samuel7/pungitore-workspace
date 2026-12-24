# Herdr help

The **Ayuda** panel: the fifth tab of the right-hand column, next to Modelos.
It shows a short guide that explains this setup — the three plugins, the three
orientation commands, the four Hard Rules and the Learning Loop — so that the
answer to "what is this thing I am running" never needs the window to be left.

**What you see:**

- The panel fills the right-hand column (368px in this layout), on a
  `theme().surface` background, padded 8px, and scrolls with a scrollbar.
- One word at the top, "Ayuda", in 12.5px semibold `theme().foreground`.
- Under it four sections, each a title in 11.5px semibold `theme().foreground`
  and a paragraph in 11px `theme().dim`: "Los tres plugins", "Los comandos de
  orientación", "Las Hard Rules", "El Learning Loop".
- Under them the two closing lines, in 10.5px `theme().muted`: where Herdr's
  own help is, and where the long version lives.

**How it behaves:**

- **Opening.** The person clicks "Ayuda" in the tab strip of the tab bar, the
  same strip that carries Files, Changes, To-dos and Modelos. The panel is the
  fifth child of the `panel-body` stack, so it is shown and hidden with the
  others and remembered per space.
- **The guide.** It is read from the mod's own folder, `mods/herdr-help/guia.txt`
  in Herdr's app home — the copy that travels with the mod, so the tab is never
  empty, with or without a checkout of the repository (ADR-0046). The file is
  read again every ten seconds, so an edit is picked up without a restart of
  Herdr.
  - The file is plain text: a line starting with "#" opens a section and is its
    title, the lines that follow are its text — one paragraph per block of
    lines — and a line of dashes ends the sections, with the closing lines
    after it.
- **No guide, no panel.** With no guide that reads, the panel says where it is
  read from and stops there.
- **What the guide does not carry.** The key bindings are not in it: Herdr's
  own help mod already shows them, and a second copy of them would be a second
  truth about them. The vocabulary of `GLOSSARY.md` is not in it either: the
  glossary is the repository's own dictionary and the guide is a quick
  reference.

**Built from:**

- **The layout.** `workspace/layouts/herdr.json`: the `panel-body` stack gains a
  fifth child, `help`, whose content is the `herdr-help` mod.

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
  │   │           └── help (block, mod herdr-help)
  │   └── status (block, mod workspace-status, 28px)
  ```

- **The mod itself.** `mods/herdr-help/main.js` and `mods/herdr-help/mod.json`,
  which is `{ "place": "none", "title": "Ayuda", "size": 320 }` — `"place":
  "none"` means the mod appears only where the layout puts it, here as the
  fifth child of the panel stack.
- **The guide.** `mods/herdr-help/guia.txt`: the short Spanish guide, in four
  sections and two closing lines.
- **The tab strip.** `mods/herdr-tabs/main.js` draws the button: the `enabled`
  list now always carries "help", the way it always carried "todos" and
  "models", and the button is `panelButton("help", "Ayuda",
  "mods/herdr-help/help.svg")`.
- **`herdr` functions it calls.** `theme()`, `appHome()`, `checking()`,
  `readTextFile()`.
- **Its own pseudo-commands** — none: the tab only shows the guide.
- **Its art.** `mods/herdr-help/help.svg`: a question mark in a circle, drawn in
  the lucide style the other glyphs use, tinted with the text colour.

**Watch out:**

- **The guide is a file, not a setting.** It travels with the mod and
  `install-setup.sh` copies it into Herdr's app home; the panel reads that
  copy and never a checkout, so an edit to the guide in the repository does
  not reach the panel until the setup is installed again.
- **The guide names what it explains.** The plugin names, the command names,
  the counts and the documents in it can go stale while the panel keeps
  showing them; the suite in the Herdr Bridge plugin's scripts
  (`scripts/test-mod.mjs`) is what holds the guide honest, checking every
  name it uses against the repository's own inventory (ADR-0047).
- **The panel is a child of the stack, not a tab of its own.** It is shown and
  hidden with the other four, and the choice is remembered per space.
- **The guide is short on purpose.** A guide that grows into a document stops
  being read, and the documents are one repository away.

**Done when:**

- `herdr-app check ~/.config/herdr-app/mods/herdr-help` exits 0 with "check
  passed".
- The tab strip carries an "Ayuda" button next to Files, Changes, To-dos and
  Modelos, and clicking it shows the guide: a word at the top, the four
  sections, and the two closing lines.
- The guide is read from the mod's own folder in Herdr's app home, in Spanish,
  with no checkout of the repository on the machine.
- The guide points at Herdr's own help for the key bindings, carries no
  glossary, and says where the long version lives.
- The suite checks the names the guide uses against the repository's own
  inventory: a plugin renamed, a command moved, a count that changed or a
  document that is gone makes the suite red (ADR-0047).
