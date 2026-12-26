# The conversations come back with the machine

We decided that a mod inside Herdr, `pungitore-sessions`, keeps the
conversations alive across a shutdown: while the agents run, the mod writes down
in a file under Herdr's app home the Claude Code session id, the folder and the
program of every terminal that runs one, and when the machine comes back it
sends `claude --resume <id>` into the terminals that came back as plain shells,
matched by the address the core gives back and told apart from a conversation
that was closed on purpose by the pid of the core the entry was written against.
The exact session was chosen over `--continue`, because `--continue` picks the
last conversation of a folder and would put the wrong one back in a workspace
where several folders hold several conversations, and the mod was chosen over a
script outside Herdr because only Herdr knows which terminal is which space and
which tab. A `systemd --user` unit starts Herdr at the session start, because
the core alone keeps the terminals but cannot show the spaces — the spaces
themselves come back from the core's own document — and an agent that is not
running cannot be resumed.
