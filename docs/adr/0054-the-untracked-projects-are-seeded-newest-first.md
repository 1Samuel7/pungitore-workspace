# The untracked projects are seeded newest first

We decided that the Manager seeds the untracked projects one at a time,
starting with the most recently touched one — the first project named under
**No to-do file**. For a chosen project it runs `project-seed.sh` to gather the
recent commit subjects and open GitHub issues, proposes what could become a
to-do, and writes only what the user picks, through the to-do tool.

Seeding is a decision about what the work is, not a mechanical import: a
commit subject is not an intention, and a project the user has walked away from
is named rather than revived (ADR-0033). The most recent untracked project is
the one the user is nearest to, so it is the one worth asking about first; the
rest wait their turn rather than arriving as a batch.
