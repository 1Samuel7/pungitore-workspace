# Herdr models

The **Modelos** panel: the fourth tab of the right-hand column, next to Files,
Changes and To-dos. It shows the model profiles — which model a session runs on,
how hard it thinks, and how much context it keeps before it compacts — and
offers two ways to use one.

![Herdr models](preview.png)

**What you see:**

- The panel fills the right-hand column (368px in this layout), on a
  `theme().surface` background, padded 8px, and scrolls with a scrollbar.
- One word at the top, "Modelos", in 12.5px semibold `theme().foreground`.
- Under it a line in 11px `theme().dim`: "MiniMax. La ventana es el contexto
  que se lleva antes de compactar; cada turno la paga entera."
- Then one card per profile, on `theme().popover` with a 1px `theme().border`
  border, rounded 6px, padded 8px. A card holds:
  - a first line: the profile's name in 12.5px semibold `theme().foreground`, the
    model id in 10.5px `theme().dim` (truncated), and at the right the price
    per million tokens in 10.5px `theme().muted`, "0,80 $ in · 3,10 $ out";
  - an optional second line in 10.5px `theme().dim`, when the profile has a
    `priceNote`: a price that changes with the hour says when, right under the
    price it qualifies;
  - a second line in 10.5px `theme().dim`: "esfuerzo high · ventana 900K antes
    de compactar";
  - a third line in 11px `theme().muted`: what the profile is for;
  - two pills: **Abrir sesión** (filled, `theme().solid` on
    `theme().solid_foreground`) and **Cambiar aquí** (outlined,
    `theme().chrome` on `theme().muted`). Both are 23px tall, rounded 5px.

**How it behaves:**

- **Opening.** The person clicks "Modelos" in the tab strip of the tab bar, the
  same strip that carries Files, Changes and To-dos. The panel is the fourth
  child of the `panel-body` stack, so it is shown and hidden with the others and
  remembered per space.
- **The profiles.** They are read from `~/.claude/profiles.json`, the same file
  the `cc` command reads, so the panel and the command cannot disagree. The copy
  that ships in the mod's own folder (`mods/herdr-models/profiles.json`) is the
  fallback when the person's file is missing or unreadable. The file is read
  again every ten seconds, so an edit is picked up without a restart.
  - A profile is `{id, label, model, effort, window, price:{in,out}, use}` and
    may carry a `priceNote` for a price that changes with the hour. `window` is
    in tokens; the prices are USD per million tokens.
- **Abrir sesión** opens a new tab in the space in front, running
  `claude --model <model> --effort <effort> --autocompact <window>`. Nothing in
  `~/.claude/settings.json` is read or written by this: the three numbers travel
  on the command line. The tab is named "Claude · <label>".
- **Cambiar aquí** types `/model <model>` and then `/effort <effort>` into the
  focused terminal, the way a person would type them, and posts a notification
  saying what was set. A session already in conversation keeps it: only its model
  and its effort change. The context window follows on its own — Claude Code
  reads one window per model out of `~/.claude/settings.json` (ADR-0037).
  - The text goes out through herdr-core, which waits for a quiet moment before
    it types, so each command is left 1.2s and 1.5s to land before the next one
    goes and before the panel looks at the screen.
  - Claude Code asks before it re-reads a conversation that was cached at
    another effort ("Change effort level? 1. Yes, switch to …"). The panel
    reads the screen, and when that question is there it presses enter, which
    takes the first answer: the yes. Without this the switch would sit
    half-done behind a question.
  - The notification reports the effort the session ended up with, read from the
    status line ("medium · /effort"), not the effort that was asked for. When
    the screen shows no such line, the notice says what was sent instead.
- **Nothing is sent on a click.** Neither button spends the plan's tokens:
  "Abrir sesión" starts a session that has not been given a message, and
  "Cambiar aquí" types a command, which costs nothing.
- **No terminal, no effect.** With no focused terminal, "Cambiar aquí" posts a
  warning ("No hay ninguna terminal con el foco.") and does nothing. With no
  space open, "Abrir sesión" says so too.
- **No profiles, no panel.** With no profiles file that reads, the panel says
  where they are read from and stops there.

**Built from:**

- **The layout.** `workspace/layouts/herdr.json`: the `panel-body` stack gains a
  fourth child, `models`, whose content is the `herdr-models` mod.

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
  │   │   ├── main (block, tab active, pane header herdr-pane 30px top, focus #3fae6a)
  │   │   └── panel (column, 368px, min 280, max 900, hidden)
  │   │       └── panel-body (stack, active files)
  │   │           ├── files (block, mod files)
  │   │           ├── changes (block, mod changes)
  │   │           ├── todos (block, mod pungitore-panel)
  │   │           └── models (block, mod herdr-models)
  │   └── status (block, mod workspace-status, 28px)
  └── b037df0d… (block, mod pungitore-panel, 320px)
  ```
- **The mod itself.** `mods/herdr-models/main.js` and `mods/herdr-models/mod.json`,
  which is `{ "place": "none", "title": "Modelos", "size": 320 }` — `"place": "none"`
  means the mod appears only where the layout puts it, here as the fourth child
  of the panel stack.
- **The tab strip.** `mods/herdr-tabs/main.js` draws the button: the `enabled`
  list now always carries "models", the way it always carried "todos", and the
  button is `panelButton("models", "Modelos", "mods/herdr-models/model.svg")`.
- **`herdr` functions it calls.** `spaces()`, `focused()`, `theme()`, `run()`,
  `hc()`, `home()`, `appHome()`, `checking()`, `notify()`, `readTextFile()`.
- **Commands it runs.** `tab.new {name, space, argv}`; through herdr-core,
  `send`, `read` and `keys` on the focused terminal.
- **Its own pseudo-commands** — none: both buttons act directly.
- **Its art.** `mods/herdr-models/model.svg`: a chip, drawn in the lucide style
  the other glyphs use, tinted with the text colour.

**Watch out:**

- **The profiles are a file, not a setting.** `~/.claude/profiles.json` is not
  written by the mod and not read by Claude Code: it is the shared truth of the
  panel and the `cc` command. If it is moved, the panel falls back to the copy
  in its own folder and the person is no longer looking at their own numbers.
- **The window of the profile is not the window of the model.** "Abrir sesión"
  passes `--autocompact`, which wins over the setting; a session opened from
  the panel uses the profile's window. A session opened any other way uses the
  window Claude Code reads for that model out of `~/.claude/settings.json`
  (ADR-0037). The two can differ, and the profile is the one the person chose.
- **"Cambiar aquí" types into whatever has the focus.** It types `/model` and
  `/effort`, which are Claude Code's own commands; in a plain shell they are
  just text. It waits between the two, because herdr-core types only in a quiet
  moment and the first command has to be read before the second arrives.
- **The send has to come from the app, not from a terminal.** A terminal that
  sends text to another terminal has it wrapped in `<hc from="t7">`, and a
  wrapped `/model` is a prompt for the model, not a command. The Herdr app
  sends with no wrapping, so the commands land as commands. A build that
  sends from a shell, or that adds the wrapper itself, breaks this.
- **The commands Claude Code saves are saved.** `/model` and `/effort` are
  Claude Code's own commands, and Claude Code saves what they set as the
  default for new sessions: `/model` writes `"model"` into
  `~/.claude/settings.json`, and `/effort` writes an `effortLevel` for that
  model into `modelSettings` (in lower case — `modelSettings["minimax-m3"]`,
  which matches the model id in any case and so does pin the effort of later
  plain sessions on that model). The panel does what typing does, no more and
  no less; it does not write `~/.claude/settings.json` itself.
- **The effort is not pinned by the mod.** The mod sends the effort on the
  command line when it opens a session, and nothing in the settings fixes one,
  so `--effort` and `/effort` keep working (ADR-0009). Claude Code's own
  default is "high".
- **The panel is a child of the stack, not a tab of its own.** It is shown and
  hidden with the other three, and the choice is remembered per space.

**Done when:**

- `herdr-app check ~/.config/herdr-app/mods/herdr-models` exits 0 with "check passed".
- The tab strip carries a "Modelos" button next to Files, Changes and To-dos,
  and clicking it shows the panel with one card per profile: the name, the
  model, the price, the effort, the window and what it is for.
- "Abrir sesión" opens a tab named "Claude · <label>" running Claude Code with
  that model, that effort and that window, and nothing in
  `~/.claude/settings.json` changes.
- "Cambiar aquí" types `/model` and `/effort` into the focused terminal and
  posts a notification saying what was set. The session's banner changes to
  the new model and the new effort, the commands reach Claude Code as
  commands (not as text with a `<hc from=…>` wrapper around it), and a
  "Change effort level?" question is answered by itself.
- With no profiles file that reads, the panel says where they come from.
