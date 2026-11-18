#!/usr/bin/env bash
# The workspace the case runs in: a repository with a to-do list, so that the
# agent has something to write to and the rule has something to protect.
set -uo pipefail

cd "$PWD" || exit 1
printf '# To-do\n\n- [ ] First thing\n' > TODO.md
