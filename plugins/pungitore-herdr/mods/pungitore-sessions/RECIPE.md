# Pungitore sessions

The mod that keeps the conversations alive across a shutdown. It writes down
which Claude Code session each terminal is in, and puts those conversations back
when the machine comes up again (ADR-0056).

**What you see:**

- One line in the sidebar, under the dock: a `↻` and a count in 10.5px
  `theme().dim`. "sin sesiones guardadas" when there is none, "3 sesiones
  guardadas" when there are, and, for twenty seconds after a conversation has
  been put back, "2 sesiones retomadas".

**How it behaves:**

- **The ledger.** While the agents run, the mod writes down, for every
  terminal of this machine that runs Claude Code, the session's id, the folder
  it works in, the program it was started with, the space and the tab it
  belongs to, the name it has on screen, the pid of the core it was written
  against and the time. The ledger is `sessions/ledger.json` under Herdr's app
  home, keyed by the terminal's address. It is a file and not a memory,
  because a memory is what a shutdown takes away.
- **The session id comes from Claude Code itself.** Claude Code writes one
  small file per running session, named after the process that runs it, with
  the session's id and its folder in it. The mod reads that file for the
  process the terminal is running, so the id is the real one and not a guess
  made from the title.
- **A tick every four seconds.** The terminals are read, the ledger is
  brought up to date and the conversations that were lost are put back. The
  ledger is written only when something changed, so an idle machine does not
  write anything.
- **What comes back is a plain shell.** Herdr's core keeps a terminal alive
  while the window is closed, but a shutdown takes the terminal with it: the
  core revives it as a shell in the same folder, with the same address and the
  same space and tab labels, and the conversation is gone. The mod looks for
  those shells and types the conversation back into them.
- **The command that puts a conversation back** is `claude --resume <id>`,
  typed in the folder the session was in, with the flags that are safe to
  start again (`--dangerously-skip-permissions`, `--permission-mode`,
  `--model`, `--effort`) and none of the ones that are not (a first message to
  send, a worktree to make). The text goes out through herdr-core, from the
  app, so it lands as a command and not as a prompt.
- **The pid of the core tells a lost terminal from a closed one.** A core that
  was started again has a new pid. An entry written against the core that is
  running now was written by a conversation that was closed here, on purpose:
  it is dropped, and nothing is resumed. An entry written against another core
  belongs to a terminal that was lost and came back: its conversation goes
  back with it. The pid is read at most every ten seconds, and again when a
  decision depends on it.
- **A conversation with nothing in it is not resumed.** Claude Code writes a
  transcript per conversation, and a session that never had a message has
  none: there is nothing to go back to, so the entry is dropped and the
  terminal is left alone.
- **A conversation is put back once.** The terminal is marked as done, so a
  shell that stays a shell — because `claude` was not there, or the
  conversation was deleted — is not typed at again and again.
- **Another machine's terminals are left alone.** Their addresses carry the
  machine's name, and their sessions live over there.
- **Old entries are dropped.** An entry whose terminal has been gone for a
  month is removed: the ledger is a book of what is running, not a history.

**Built from:**

- **The layout.** `workspace/layouts/herdr.json`: the `sidebar` column gains a
  child, `sessions`, 22px tall, whose content is the `pungitore-sessions` mod,
  between the `dock` and the `sidebar-footer`.
- **The mod itself.** `mods/pungitore-sessions/main.js` and
  `mods/pungitore-sessions/mod.json`, which is
  `{ "place": "none", "title": "Sesiones", "size": 320 }` — `"place": "none"`
  because the layout places it, not the mod.
- **`herdr` functions it calls.** `terminals()` for the terminals and what runs
  in them, `hc()` to ask the core for its pid and to type the command into a
  terminal, `home()` for the folder Claude Code writes its sessions in,
  `appHome()` for the folder the ledger is written to, `theme()` for the
  colours, `checking()` to stand down during `herdr-app check`.
- **Commands it runs.** Through herdr-core: `server status --json` (the pid of
  the core) and `send` (the command that puts a conversation back).
- **Its own pseudo-commands** — none.
- **Its art** — none: the mark is the `↻` character.

**Watch out:**

- **The mod has to be in a block that is shown.** A copy of a mod starts the
  first time its block is shown: a block marked `hidden` never starts it, and
  neither does a mod whose block is in a panel that is closed. The strip in the
  sidebar is visible, so the mod runs; put it in a hidden block and it does
  nothing at all, without a word.
- **The address is what ties a terminal to its conversation.** The core
  revives a lost terminal with the same address, so the ledger's key is the
  address and not the title: the title is lost with the terminal and comes
  back as `person@host:folder`.
- **The shell has to be up before the command is typed.** A terminal that has
  just been revived is still starting its shell; the mod waits for a shell it
  can see and types then.
- **The send has to come from the app, not from a terminal.** A terminal that
  sends text to another terminal has it wrapped in `<hc from="t7">`, and a
  wrapped command is a prompt for the model, not a command. The Herdr app
  sends with no wrapping.
- **The ledger is written under the app home.** A mod may write there and
  nowhere else, so the ledger travels with the rest of Herdr's setup and is
  gone when the setup is removed.
- **The mod stands down while `herdr-app check` loads it.** `checking()` is
  true there, and the mod writes nothing and types nothing while it is.

**Done when:**

- `herdr-app check ~/.config/herdr-app/mods/pungitore-sessions` exits 0 with
  "check passed".
- A terminal running Claude Code has an entry in
  `~/.config/herdr-app/sessions/ledger.json`, with the session's id, its
  folder, the space and the tab it belongs to.
- After the core is killed and started again, the terminal that was running
  Claude Code is a shell again, and a few seconds later it is running the
  same conversation, in the same folder, with the same name and the messages
  it had.
- A terminal whose agent was closed by hand while Herdr was running is not
  resumed, and its entry is gone from the ledger.
- A session that never had a message is not resumed, and the terminal shows
  no error.
- A terminal of another machine is neither written down nor resumed.
