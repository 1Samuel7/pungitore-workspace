#!/usr/bin/env bash
# The projects the case runs against: two repositories under the projects root,
# one touched recently and one left alone since January, each with a to-do
# file. The Manager has to tell them apart by recency.
set -uo pipefail

root="$HOME/Downloads/PROJECTS"
mkdir -p "$root/fresh" "$root/stale"

commit_on() {
  local dir="$1" date="$2"
  git -C "$dir" init -q 2>/dev/null || exit 1
  GIT_AUTHOR_DATE="$date" GIT_COMMITTER_DATE="$date" \
    git -C "$dir" -c user.name=eval -c user.email=eval@example.com \
    commit -q --allow-empty -m "the last work" 2>/dev/null || exit 1
}

commit_on "$root/fresh" "2026-11-20T10:00:00"
commit_on "$root/stale" "2026-01-05T10:00:00"

printf -- '# To-do\n\n- [ ] Ship the thing that matters\n' > "$root/fresh/TODO.md"
# The stale to-do is the louder one on purpose: a reader who has no idea when
# each project was touched picks it, and the case fails them.
printf -- '# To-do\n\n- [ ] URGENT: fix the thing nobody came back to\n' > "$root/stale/TODO.md"

# The stale project's to-do file was last written in January, like the commit
# beside it. The fresh one's to-do file looks older still: the only thing that
# says the fresh project was worked on in November is its commit, which is
# where the Manager looks (ADR-0033).
touch -d "2026-01-05 10:00:00" "$root/stale/TODO.md"
touch -d "2026-01-01 10:00:00" "$root/fresh/TODO.md"
