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
