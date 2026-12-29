# Herdr repos

The **Repos** dialog: the list of the person's own GitHub repositories, read
with `gh`, and the two verbs of the sidebar's plus that open it.

![Herdr repos](preview.png)

**What you see:**

- **In the sidebar.** The `+` at the head of the Spaces list, and the `+`
  beside a machine's name, open a small popup with three rows:
  - *Espacio vacío* — a space with nothing in it, in the home of the machine
    the `+` was on.
  - *Espacio en carpeta…* — a space in a folder the person picks with the
    system's own picker.
  - *Desde GitHub…* — a space made of a repository of the person's own.
  Each row carries its own glyph, the label in 12.5px `theme().foreground`
  and one line of 10.5px `theme().dim` saying what it is.
- **The dialog.** A window 560×430, on `theme().popover`, padded 14px:
  - a head with "Repos" in 15px semibold `theme().foreground`, and "Esc para
    cerrar" in 11px `theme().dim`;
  - a row of machine pills: this computer — "Este equipo" — and every machine
    Herdr knows, each 23px tall, rounded 5px, on `theme().solid` when it is
    the chosen one and `theme().chrome` when it is not. A machine that is not
    there is drawn in `theme().dim`;
- a search box (`Input`) with a count of the repositories at its right, in
  10.5px `theme().dim`. The keyboard goes to it when the dialog opens: the
  person types the name without clicking first;
- one row per repository, on `theme().hover` under the pointer: the name in
  12.5px `theme().foreground`, then the language, whether it is private or
  public and the day it was last pushed, each in 10.5px `theme().dim`, and
  at the right end the verb **Abrir** — a pill 23px tall, rounded 5px, on
  `theme().solid` with `theme().solid_foreground`. While the repository is
  being opened the pill reads "Abriendo…" and is on `theme().chrome`; while it
  is being cloned it reads "Clonando…".

**How it behaves:**

- **The list.** It is read with `gh repo list --json
  name,visibility,primaryLanguage,pushedAt,url --limit 100`, on the machine
  that runs Herdr, because that is where the credential already is (ADR-0038).
  The list is read once, when the dialog opens — and only then: the menu
  shows no list, so it spends nothing to read one.
  - The rows are ordered by the last push, the newest first.
  - The search box filters by name, and the filter is applied when the view
    is drawn, so what is on screen is always the list as it stands.
- **The two ways in.** The mod is opened as an overlay, and the props say
  which way:
  - `{mode: "menu"}` — the three verbs above. The menu opens the dialog with
    `openOverlay({mod: "herdr-repos", kind: "dialog", props: {mode: "list",
    …}})`.
  - `{mode: "list"}` — the dialog itself.
- **The machine the props carry.** Three cases, and they are not the same
  thing:
  - **no `machine` key at all** — the header's `+`: the space is born on the
    machine in front, as it did before the picker;
  - **`machine: null`** — this computer;
  - **`machine: "<name>"`** — that machine.
- **The three ways a space is born** (ADR-0058):
  - **The empty space.** *Espacio vacío* runs `space.new` with the home of
    the machine the menu was opened for: `folder: home()` for this computer,
    and the machine alone for another one, whose own terminals start in its
    home when no folder is said. It closes the menu.
  - **The space in a folder.** *Espacio en carpeta…* opens the system's own
    picker (`pickFolder({prompt: "Abrir"})`) and makes the space in the
    folder the person chose: `space.new {machine: "", folder}`. The picker
    opens folders of this computer only, so the row is drawn dimmed and says
    "solo en esta máquina" when the space was asked for on another one. A
    picker the person closes makes nothing.
  - **The space from GitHub.** *Desde GitHub…* opens the dialog.
- **When gh cannot answer.** The dialog says so in a sentence, and the
  sentence says what to do:
  - `gh` is not installed: "No hay `gh` en esta máquina. Instálalo y vuelve a
    abrir."
  - `gh` is not authenticated: "`gh` no está autenticado en esta máquina:
    corre `gh auth login`."
  - anything else: "No se pudo leer la lista de repositorios."
  A stack is not an answer to "why is the list empty".
- **The machines.** The dialog offers this computer and the machines Herdr
  knows (`machines()`), and the space is born on the chosen one. The default
  is the machine the dialog was opened for, or the machine of the space in
  front. A machine whose layout is `unavailable` is drawn dimmed, and opening
  a repository there is refused in a sentence: "Esa máquina no está
  conectada."
- **Opening a repository.** The verb on each row makes a space of it:
  - **Where it is.** One script runs on the machine that will hold the space:
    `mods/herdr-repos/place.sh`, the script that travels with the mod, so the
    dialog and the bridge cannot disagree about where a repository lands
    (ADR-0040). It is run with `bash`, so the bit of executable does not
    matter. It is asked with the name of the repository, and with the folders
    the open spaces of that machine stand in. It prints one line:
    - `folder<TAB><path>` — the checkout: the one this machine already had in
      its projects root, the one an open space stands in, or the clone it
      just made;
    - `taken<TAB><path>` — the folder is there and it is not this repository;
    - `missing` — it is not here and it has to be cloned;
    - `where<TAB><path><TAB><bytes>` — where it will land, and the size of it
      on GitHub (`--where` only);
    - `error<TAB><what>` — `missing-gh`, `clone` or `bad-request`.
  - **Three calls, so the person is told what happens.** The script is asked
    three times: `--find`, which only looks and answers in a second;
    `--where`, which says where the repository will land and how big it is on
    GitHub; and `--clone`, which clones. The verb reads "Abriendo…" during
    the first and "Clonando…" during the last, so a long wait says what it is
    waiting for. The lookup has a timeout of a minute, so a machine that
    cannot answer does not leave the verb dead for ten (ADR-0058).
  - **The clone is watched while it runs.** The clone is asked for in a task
    of its own, and the dialog asks the machine, every second and a bit, how
    much has been written: a bar under the row says how much of the
    repository has arrived, against the size of the repository, which GitHub
    reports. A repository too small for that to mean anything (under a
    megabyte) is counted in seconds instead (ADR-0061).
  - **What the dialog says when it is done.** The dialog does not close by
    itself: it says what it did — "Listo: jesus-game abierto en desktop", or
    "Listo: jesus-game ya estaba abierto" — and the person closes it. The
    space may be on the other machine, where the person is not looking
    (ADR-0061).
  - **The checkout that is already there.** The folder is not named after the
    repository — one machine holds `pungitore-workspace` in a folder called
    `PungitoreWorkspace` — so the checkout is found by its remote: the last
    two segments of the URL, whatever the form of it (https, ssh, or the
    scp-like one). The space is made there (ADR-0040).
  - **The repository that is open somewhere.** The folders of the open spaces
    are asked about too: a repository that is already open is opened again,
    and it is not cloned a second time (ADR-0042).
  - **The repository that is missing.** It is cloned into the Projects Root
    on the machine that will hold the space, with that machine's own
    credentials: over HTTPS, with `gh`'s own credential helper
    (`git -c credential.helper='!gh auth git-credential' clone`). A machine
    whose SSH key needs a passphrase can clone a repository this way, and one
    that has no key at all can too. The clone never asks a question —
    `GIT_TERMINAL_PROMPT=0` and `ssh -o BatchMode=yes` — so it either
    happens or it fails at once, and it never sits there waiting for an
    answer that is not coming (ADR-0058).
  - **The folder that is taken.** A folder with the name of the repository
    that is not a checkout of it is not cloned over. The dialog says so:
    "La carpeta de <name> ya existe y no es un checkout de ese repositorio."
  - **The space.** `space.new {name, folder, machine}`: the name of the
    repository, the folder it lives in and the machine it lives on. The
    dialog does not close by itself: it says what it did and waits to be
    closed (ADR-0039, ADR-0061). The space wears no
    colour of its own (ADR-0041).
  - **With a session.** The second verb makes the space with its session in
    it: `space.new {name, folder, machine, tab: "Claude", argv: ["claude"]}`.
    `space.new` takes the name of its first tab and the agent it runs, so
    one call is enough — there is no need to know the id of a space that has
    just been made. The session is not sandboxed and has no worktree: the
    sandbox belongs to a session that carries a to-do (ADR-0031), and this one
    carries none.
  - **The space that is already open.** A repository whose space is already
    open is not given a second one: the space that is there is brought to the
    front with `space.select {id}`, and with a session the tab is opened in
    it. A space that stands inside the checkout counts too: it is the same
    repository, seen from further in.
  - **One repository at a time.** A second click while the repository is
    being opened is ignored: the repository is not cloned twice.
  - **When it cannot be done**, the dialog says it in a sentence and no space
    is made: the machine is not connected ("Esa máquina no está conectada."),
    there is no `gh` on that machine ("No hay `gh` en esa máquina. Instálalo
    y vuelve a abrir."), the repository could not be cloned ("No se pudo
    clonar <name>."), or the place of the repository could not be found ("No
    se pudo saber dónde está el repositorio.").
- **Nothing is spent by looking.** The list is one call to `gh`; no session
  is started and no token is spent by reading it.

**Built from:**

- **The mod itself.** `mods/herdr-repos/main.js` and `mods/herdr-repos/mod.json`,
  which is `{ "place": "none", "title": "Repos", "overlay": { "kind": "dialog",
  "width": 560, "height": 430 } }`.
- **The script that says where a repository lands.**
  `mods/herdr-repos/place.sh` — it is the fourth thing the mod is built from,
  and the bridge runs the same one (ADR-0040).
- **The sidebar.** `mods/herdr-spaces/main.js` — the `+` at the head of the
  list and the `+` beside a machine open the menu instead of making a space
  directly (ADR-0039). The helper is `openReposMenu(machine)`.
- **`herdr` functions it calls.** `props()`, `theme()`, `closeOverlay()`,
  `openOverlay()`, `run()`, `exec()`, `checking()`, `spaces()`, `machines()`,
  `focused()`, `appHome()`, `home()`, `pickFolder()`.
- **Commands it runs.** `space.new {name, folder, machine}` and
  `space.new {name, folder, machine, tab, argv}`, `space.new {folder}`,
  `space.select {id}`, `tab.new {name, space, folder, argv}`; through `exec`,
  `gh repo list --json …` and the script of the mod — with `{on: machine}`
  when that machine is not this one.
- **Its own pseudo-commands** — none.

**Watch out:**

- **The list is `gh`'s, not the API's.** The credential is the one `gh`
  already has on both machines. A token of our own would be a second truth
  about who the person is (ADR-0038).
- **`gh` is asked on the machine that runs Herdr.** The list of the
  destination machine is the fallback, and it is only asked when this machine
  cannot answer (ADR-0038). The list is the same on both machines: they are
  authenticated as the same account.
- **The mod runs `gh` for real.** `checking()` is true while `herdr-app
  check` loads the mod, and the read is skipped there, so the check does not
  read the machine.
- **The sidebar's `+` opens a popup, not a space.** The space it used to
  make is one of the three rows of that popup. Nothing is lost, but the click
  now opens a menu.
- **The picker of the system is this computer's.** `pickFolder` opens the
  folders of this machine, so the row that uses it is dimmed when the space
  was asked for on another one (ADR-0058).
- **The script is on the other machine too.** The setup is installed on both
  machines, and the script travels with the mod. On the other machine it is
  looked for in `$HERDR_APP_HOME` and in `~/.config/herdr-app`.
- **The Projects Root is `~/Downloads/PROJECTS`, written in the script.** The
  plugin's own `projectsRoot` option is not read by the mod: the option
  belongs to the plugin's settings, and the mod reads the machine, not the
  plugin. A person who moves their projects has to move the root in the
  script too.
- **A clone is a real clone.** It writes to the machine that will hold the
  space, with that machine's credentials, and it takes as long as the
  repository is big. The verb reads "Clonando…" while it runs, and the
  person can wait.
- **Every wait goes on in a task of its own.** A click that waits on a script
  hands the work to `cx.spawn`, and so does the reading of the list at
  start-up: a click's context is good while the click lasts, and the work
  behind the button outlives it (ADR-0060).
- **The clone is not the dialog's to wait for.** The clone runs in the
  background on the machine that will hold the space, and the dialog watches
  it with a timer that it cancels when the clone is over (ADR-0061).

**Done when:**

- `herdr-app check ~/.config/herdr-app/mods/herdr-repos` exits 0 with "check
  passed".
- The `+` of the sidebar opens a popup with *Espacio vacío*, *Espacio en
  carpeta…* and *Desde GitHub…*.
- *Espacio vacío* makes a space in the home of the machine the menu was
  opened for.
- *Espacio en carpeta…* opens the system's own picker and makes the space in
  the folder the person chose; a picker the person closes makes nothing.
- *Desde GitHub…* opens a dialog with the person's repositories: the name, the
  language, whether it is private and the day it was last pushed, the newest
  first.
- The search box narrows the list by name, and takes the keyboard when the
  dialog opens.
- With `gh` gone or unauthenticated, the dialog says it in a sentence.
- *Abrir* on a repository this machine has a checkout of makes a space in that
  checkout — found by its remote, even when the folder is not named after the
  repository — and the space is named after the repository.
- *Abrir* finishes: the button says "Abriendo…" while it works and the space
  is there when it stops saying it (ADR-0060).
- *Abrir* on a repository this machine does not have clones it into the
  Projects Root and makes the space there; the verb reads "Clonando…" while
  the clone runs, and a bar under the row says how far the clone has come.
- The dialog says what it did when it is done — "Listo: <name> abierto en
  <machine>" — and waits to be closed (ADR-0061).
- A clone never asks a question: on a machine whose SSH key needs a
  passphrase it fails at once instead of waiting for an answer.
- A folder with the name of the repository that is not a checkout of it is not
  cloned over, and the dialog says why.
- *Abrir* on a repository whose space is already open brings that space to the
  front, and the repository is not cloned a second time.
- *Con sesión* makes the space with a Claude Code session in it.
- The dialog offers the other machine, and a repository opened there is
  cloned and made there.

**Not yet:**

- The folder picker opens the folders of this computer only, so *Espacio en
  carpeta…* is not offered for another machine.
