# To-do

The first open item is the next one — the order of this file is its priority.

- [x] Build pungitore-learning: capture, staging, promotion
- [x] Write the README's Herdr bridge section
- [x] Write the eval suites in evals/ so claude plugin eval can run them
- [x] Give this repository its own Verify Command (.pungitore/verify.sh) so the Stop hook checks the suites
- [x] Show how many candidate lessons are waiting in the Herdr panel, so the loop is visible without a command
- [x] Hard Rule 2 is only enforced on the Write and Edit paths; a Bash redirect to TODO.md gets through it
- [x] The Learning Loop's capture did not run when a session exited mid-turn: a /exit queued while a turn was running cut the session off and the SessionEnd hook never fired, so that session's statements were not staged. A normal exit does stage (proved by a headless session). Decide whether to capture on Stop as well, so an abrupt exit cannot lose a session's lessons.
- [x] The Herdr monitor prints a line into every session on every agent status change, and each change wakes the session and bills a model call: one session saw 462 wakes and 27M cached-context tokens from it. It is off for now (the installed copy's monitors/monitors.json is emptied, and the backup is beside it); decide whether to make it quieter (report only blocked and done) or remove it.
- [x] The main-commit guard let one `git commit` through to main: the same command line is denied when the hook is run by hand, with the payload the harness sent, so the hole is not understood. The commit was undone and the work redone on a branch. Find what let it past, and make the rule hold every time.
- [x] An agent started through the Herdr bridge runs in a sandbox — a worktree or a container — so a session that goes wrong cannot write outside it. Decide where the sandbox lives: Herdr's session runtime, or a wrapper the bridge starts the session through.
- [x] An agent that tracks every project and every project's to-dos, so one question — what can I work on — is answered across the projects, including the to-dos left behind and forgotten. The repositories' TODO.md files are the truth (ADR-0005); the agent reads them.
- [ ] The Manager can seed a project's to-do file from its commits and issues, but no project has been seeded yet: eight of the nine projects under the root hold no to-do file, so their outstanding work is held nowhere. Seed them one at a time, choosing what becomes a to-do.
  → The user has not been taught what the Manager is: that one question — what can I work on — is answered across the projects, that recency decides the ranking, that an old project is named and left alone rather than revived, and that the answer is a command per line. Dedicate some time to teaching it.
  → A Herdr panel across the projects, showing every project's to-dos at once the way the panel shows one repository's. It waits until the answer's shape has proved itself in a session.
- [ ] The user has not been taught what the Manager is: that one question — what can I work on — is answered across the projects, that recency decides the ranking, that an old project is named and left alone rather than revived, and that the answer is a command per line. Dedicate some time to teaching it.
- [x] A star map for the to-dos: every to-do is a star and the ones that need each other form a constellation. Hovering a star says what it is about; clicking it opens the menu that sends it to the chat, edits it afterwards, drops it or reorders it by priority.
- [x] The to-do data carries the links between to-dos (a spec, its tickets, the review of the change), so the Manager reads the constellations and not only the list.
- [ ] A grill session leaves the constellations it produced: the specs and the tickets it settled become linked stars in the to-do map.
- [ ] A Herdr panel across the projects, showing every project's to-dos at once the way the panel shows one repository's. It waits until the answer's shape has proved itself in a session.
- [ ] Agents run by themselves while the user sleeps or is busy, aimed at the MiniMax plan's five-hour token window, so the tokens that refresh are spent instead of lost. The dock mod already shows how much of the plan is left; the scheduler needs the same number, and the work it picks has to be work worth doing unattended.
- [ ] The user has not been taught what the sandboxed sessions are: why the sandbox lives in the wrapper and not in Herdr's runtime, what --worktree and the settings layer do, what the sandbox does and does not confine (the Write and Edit tools are not confined; hc does not run inside it), and how to start a session that is sandboxed. Dedicate some time to teaching it.
- [ ] Add touch support to Herdr: the terminal workspace should respond to touch input (tapping to focus a pane, dragging to move the cursor, pinch and swipe gestures) so it can be used on a touchscreen device.
- [x] Combine the Herdr repository (pungitore-herdr: the mods, the layout, the themes) and this plugin repository (pungitore: the Claude Code plugins) into one repository, so the two halves of the same project live together and are versioned together
- [x] The Herdr panel's Learning Loop check called fs.access, which Herdr's fs does not have: the throw was read as 'not installed', so the 19 staged lessons could not be run from the panel. Use fs.exists, and hold the mods to Herdr's fs surface in the suite.
- [x] Show the model and the effort of the session in front on the pane's header, so the space in front always says what it is running on
- [x] The Herdr panel has no place to pick a model profile: a session's model, effort and context window are only visible from inside the session, and MiniMax charges the window on every turn. Give the panel a 'Modelos' tab that lists the profiles and can open a session with one or change the session in front, with one window per model in the settings (ADR-0037).
- [x] Herdr talks to GitHub: pick a repository from the user's own GitHub profile and open it as a space on any machine — the desktop or the laptop — cloning it there when it is missing, and starting a session in it.
- [x] Spaces, folders and repositories wear the same colour on every machine. The colour of a space lives in the machine's own shared state under a space id that differs on the desktop and on the laptop, so the same project wears a different colour on each. Decide where a space's look travels — in the repository it points at, or derived from the name — and make every mod read it from there.
- [x] A help tab in Herdr that explains Pungitore: the skills of each plugin, the orientation commands, the workflow, the Learning Loop and the vocabulary, so the setup can be learned from inside the window instead of from the README.
- [x] A space wears the colour of its project (#18)
- [x] The Look File of the project wins over the derived colour (#19)
- [x] Choosing a colour writes the Look File, and the button commits that file alone (#20)
- [x] A repository opened by the Repository Picker wears its project colour (#21)
- [x] A space on another machine says where its colour can be changed (#22)
- [x] The panel carries an Ayuda tab that explains the setup from inside the window: the three plugins, the orientation commands, the Hard Rules and the Learning Loop, in a short Spanish guide that travels with the mod (#27)
- [x] The guide that travels with the mod does not go stale behind the panel: the suite holds the help mod and checks the names the guide uses against the repository's own inventory (#28)
- [x] The 'Lessons to review' panel is a dead end: each candidate is cut at 240 characters with no way to read the whole one, the only control is a 'Run the command' button whose output has to be read by eye, and the decision — promote or dismiss — is not reachable from the panel, so the person has to leave it and promote by hand. Improve the interaction: clicking a candidate previews it whole, and the decision can be taken from where the candidate is listed.
