# To-do

- [x] Build pungitore-learning: capture, staging, promotion
- [x] Write the README's Herdr bridge section
- [ ] Write the eval suites in evals/ so claude plugin eval can run them
- [ ] Give this repository its own Verify Command (.pungitore/verify.sh) so the Stop hook checks the suites
- [ ] Show how many candidate lessons are waiting in the Herdr panel, so the loop is visible without a command
- [ ] Hard Rule 2 is only enforced on the Write and Edit paths; a Bash redirect to TODO.md gets through it
- [ ] The Learning Loop's capture did not run when a session exited mid-turn: a /exit queued while a turn was running cut the session off and the SessionEnd hook never fired, so that session's statements were not staged. A normal exit does stage (proved by a headless session). Decide whether to capture on Stop as well, so an abrupt exit cannot lose a session's lessons.
