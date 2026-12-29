#!/usr/bin/env bash
# The Verify Command for this repository.
#
# The Stop hook runs this at the end of every turn, so it has to be quick and
# it has to be honest: a suite that fails has to fail here too, or the rule
# that a turn may not end while the tests fail is a promise rather than a
# check.
#
# The end-to-end harness is deliberately not in it. It starts live Claude
# sessions and takes minutes, which is not a thing to run between two turns;
# it is run by hand, and by the release loop, not by the hook.
set -uo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
failed=0

run() {
  local label="$1"
  shift
  printf '\n=== %s\n' "$label"
  if ! "$@"; then
    printf '\n--- FAILED: %s\n' "$*"
    failed=1
  fi
}

run "the four Hard Rules" bash "$here/plugins/pungitore-core/scripts/test-guards.sh"
run "the to-do tool" bash "$here/plugins/pungitore-core/scripts/test-todo.sh"
run "the projects the Manager reads" bash "$here/plugins/pungitore-core/scripts/test-projects.sh"
run "the install path" bash "$here/plugins/pungitore-core/scripts/test-install.sh"
run "the Learning Loop" bash "$here/plugins/pungitore-learning/scripts/test-learning.sh"
run "the Herdr panel mods" node "$here/plugins/pungitore-herdr/scripts/test-mod.mjs"
run "the sandboxed sessions" node "$here/plugins/pungitore-herdr/scripts/test-sandbox.mjs"
run "the repositories of the bridge" node "$here/plugins/pungitore-herdr/scripts/test-repos.mjs"

# The manifests are what the install reads, so a broken one is a broken
# plugin. Validation is local and quick.
run "the marketplace manifest" claude plugin validate "$here"
for plugin in core herdr learning; do
  run "the $plugin manifest" claude plugin validate "$here/plugins/pungitore-$plugin/"
done

printf '\n'
if [ "$failed" -eq 0 ]; then
  echo "verify: everything passed"
else
  echo "verify: something failed"
fi
exit "$failed"
