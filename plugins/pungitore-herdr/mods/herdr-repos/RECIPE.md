# Herdr repos

The **Repos** dialog: the list of the person's own GitHub repositories, read
with `gh`, and the two verbs of the sidebar's plus that open it.

![Herdr repos](preview.png)

**What you see:**

- **In the sidebar.** The `+` at the head of the Spaces list, and the `+`
  beside a machine's name, open a small popup with two rows:
  - *Espacio vacío* — a space with nothing in it, on the machine the `+` was
    on. This is what the `+` did before.
  - *Desde GitHub…* — a space made of a repository of the person's own.
  Each row carries a git glyph, the label in 12.5px `theme().foreground` and
  one line of 10.5px `theme().dim` saying what it is.
- **The dialog.** A window 560×430, on `theme().popover`, padded 14px:
  - a head with "Repos" in 15px semibold `theme().foreground`, and "Esc para
    cerrar" in 11px `theme().dim`;
  - a search box (`Input`) with a count of the repositories at its right, in
    10.5px `theme().dim`;
  - one row per repository, on `theme().hover` under the pointer: the name in
    12.5px `theme().foreground`, then the language, whether it is private or
    public and the day it was last pushed, each in 10.5px `theme().dim`.

**How it behaves:**

- **The list.** It is read with `gh repo list --json
  name,visibility,primaryLanguage,pushedAt,url --limit 100`, on the machine
  that runs Herdr, because that is where the credential already is (ADR-0038).
  The list is read once, when the dialog opens.
  - The rows are ordered by the last push, the newest first.
  - The search box filters by name, and the filter is applied when the view
    is drawn, so what is on screen is always the list as it stands.
- **The two ways in.** The mod is opened as an overlay, and the props say
  which way:
  - `{mode: "menu"}` — the two verbs above. The menu opens the dialog with
    `openOverlay({mod: "herdr-repos", kind: "dialog", props: {mode: "list",
    machine}})`, carrying the machine the menu was opened for.
  - `{mode: "list"}` — the dialog itself.
- **The empty space.** *Espacio vacío* runs `space.new` with the machine it
  was opened for, and closes the menu.
- **When gh cannot answer.** The dialog says so in a sentence, and the
  sentence says what to do:
  - `gh` is not installed: "No hay `gh` en esta máquina. Instálalo y vuelve a
    abrir."
  - `gh` is not authenticated: "`gh` no está autenticado en esta máquina:
    corre `gh auth login`."
  - anything else: "No se pudo leer la lista de repositorios."
  A stack is not an answer to "why is the list empty".
- **Nothing is spent by looking.** The list is one call to `gh`; no session
  is started and no token is spent by reading it.

**Built from:**

- **The mod itself.** `mods/herdr-repos/main.js` and `mods/herdr-repos/mod.json`,
  which is `{ "place": "none", "title": "Repos", "overlay": { "kind": "dialog",
  "width": 560, "height": 430 } }`.
- **The sidebar.** `mods/herdr-spaces/main.js` — the `+` at the head of the
  list and the `+` beside a machine open the menu instead of making a space
  directly (ADR-0039). The helper is `openReposMenu(machine)`.
- **`herdr` functions it calls.** `props()`, `theme()`, `closeOverlay()`,
  `openOverlay()`, `run()`, `exec()`, `checking()`.
- **Commands it runs.** `space.new {machine}`; `gh repo list --json …` through
  `exec`.
- **Its own pseudo-commands** — none.

**Watch out:**

- **The list is `gh`'s, not the API's.** The credential is the one `gh`
  already has on both machines. A token of our own would be a second truth
  about who the person is (ADR-0038).
- **`gh` is asked on the machine that runs Herdr.** The list of the
  destination machine is the fallback, and it is not here yet: it belongs to
  the ticket that opens a repository on another machine.
- **The mod runs `gh` for real.** `checking()` is true while `herdr-app
  check` loads the mod, and the read is skipped there, so the check does not
  read the machine.
- **The sidebar's `+` opens a popup, not a space.** The space it used to
  make is one of the two rows of that popup. Nothing is lost, but the click
  now opens a menu.

**Done when:**

- `herdr-app check ~/.config/herdr-app/mods/herdr-repos` exits 0 with "check
  passed".
- The `+` of the sidebar opens a popup with *Espacio vacío* and *Desde
  GitHub…*; the first makes a space as it always did.
- *Desde GitHub…* opens a dialog with the person's repositories: the name, the
  language, whether it is private and the day it was last pushed, the newest
  first.
- The search box narrows the list by name.
- With `gh` gone or unauthenticated, the dialog says it in a sentence.

**Not yet:**

- Choosing a repository does not open anything yet. That is the next ticket:
  the checkout that the machine already has is opened, the missing one is
  cloned into the Projects Root, and the space is made with the repository's
  name (ADR-0040, ADR-0041).
