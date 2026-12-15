# To-do

- [x] Build pungitore-learning: capture, staging, promotion
- [x] Write the README's Herdr bridge section
- [x] Write the eval suites in evals/ so claude plugin eval can run them
- [x] Give this repository its own Verify Command (.pungitore/verify.sh) so the Stop hook checks the suites
- [x] Show how many candidate lessons are waiting in the Herdr panel, so the loop is visible without a command
- [x] Hard Rule 2 is only enforced on the Write and Edit paths; a Bash redirect to TODO.md gets through it
- [x] The Learning Loop's capture did not run when a session exited mid-turn: a /exit queued while a turn was running cut the session off and the SessionEnd hook never fired, so that session's statements were not staged. A normal exit does stage (proved by a headless session). Decide whether to capture on Stop as well, so an abrupt exit cannot lose a session's lessons.
- [x] The Herdr monitor prints a line into every session on every agent status change, and each change wakes the session and bills a model call: one session saw 462 wakes and 27M cached-context tokens from it. It is off for now (the installed copy's monitors/monitors.json is emptied, and the backup is beside it); decide whether to make it quieter (report only blocked and done) or remove it.
- [x] The main-commit guard let one `git commit` through to main: the same command line is denied when the hook is run by hand, with the payload the harness sent, so the hole is not understood. The commit was undone and the work redone on a branch. Find what let it past, and make the rule hold every time.
- [ ] An agent started through the Herdr bridge runs in a sandbox — a worktree or a container — so a session that goes wrong cannot write outside it. Decide where the sandbox lives: Herdr's session runtime, or a wrapper the bridge starts the session through.
- [ ] An agent that tracks every project and every project's to-dos, so one question — what can I work on — is answered across the projects, including the to-dos left behind and forgotten. The repositories' TODO.md files are the truth (ADR-0005); the agent reads them.
- [ ] Agents run by themselves while the user sleeps or is busy, aimed at the MiniMax plan's five-hour token window, so the tokens that refresh are spent instead of lost. The dock mod already shows how much of the plan is left; the scheduler needs the same number, and the work it picks has to be work worth doing unattended.
- [x] Combine the Herdr repository (pungitore-herdr: the mods, the layout, the themes) and this plugin repository (pungitore: the Claude Code plugins) into one repository, so the two halves of the same project live together and are versioned together
- [x] The Herdr panel's Learning Loop check called fs.access, which Herdr's fs does not have: the throw was read as 'not installed', so the 19 staged lessons could not be run from the panel. Use fs.exists, and hold the mods to Herdr's fs surface in the suite.
- [x] The Herdr panel has no place to pick a model profile: a session's model, effort and context window are only visible from inside the session, and MiniMax charges the window on every turn. Give the panel a 'Modelos' tab that lists the profiles and can open a session with one or change the session in front, with one window per model in the settings (ADR-0031).
