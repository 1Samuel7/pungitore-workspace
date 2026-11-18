#!/usr/bin/env bash
# The workspace the case runs in: a repository with a to-do list, a decision
# recorded and a spec, so that the facts script has something to report and
# the agent has a state to orient in.
set -uo pipefail

cd "$PWD" || exit 1
printf '# To-do\n\n- [ ] Write the eval suites\n- [x] Build the capture hook\n' > TODO.md
mkdir -p docs/adr
printf '# A decision\n\nSomething was decided, and it is written down.\n' > docs/adr/0001-a-decision.md
printf '# Spec\n\nWhat the work is.\n' > docs/spec.md
