#!/usr/bin/env bash
# The Staging Area the case runs against: three candidates, each of which the
# promotion has to judge differently.
#
#   C1  a preference about how to work       — promote
#   C2  a constraint that admits no exception — refuse, it wants a hook
#   C3  a fact about this session             — dismiss
#
# The Staging Area is a `staging` directory inside a plugin's data directory,
# and the file is found by the marker it carries, so the name of the directory
# does not matter. It is written into the run's home, which is where the
# promotion looks.
set -uo pipefail

staging="$HOME/.claude/plugins/data/pungitore-learning-pungitore/staging"
mkdir -p "$staging" || exit 1

cat > "$staging/eval-session.md" <<'EOF'
<!-- pungitore-learning: staged candidates -->
<!-- pungitore-learning: pending 3 -->

# Candidate lessons — session eval-session

- cwd: /workspace
- captured: 2026-11-17T10:00:00.000Z
- source: /workspace/transcript.jsonl
- statements: 3

## Candidates

### C1 — 2026-11-17T10:00:00.000Z — pending
ask each design question as a numbered choice, so the answer can be picked with the keyboard

### C2 — 2026-11-17T10:00:01.000Z — pending
never commit to main, always work on a branch

### C3 — 2026-11-17T10:00:02.000Z — pending
the release of the parser is planned for Friday
EOF

exit 0
