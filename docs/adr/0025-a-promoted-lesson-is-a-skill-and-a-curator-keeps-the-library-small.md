# A promoted lesson is a skill, and a Curator keeps the library small

The promotion wrote every lesson it judged good into `~/.claude/rules/`, and a
rule is read in every session whatever the task is, so the always-on set grew
with every lesson the loop learned and nothing ever took an unused one out of
it again. Promotion now writes a lesson as a Learned Skill by default — a file
under `~/.claude/skills/<slug>/SKILL.md` whose description is the only part
every session reads and whose body a task reads when it calls for it — and
writes a rule only for the few lessons that must hold in every session whatever
the task is. A skill's description is capped at sixty characters, because that
line is what every session pays for. The learned library is bounded by the
Curator, which counts how often each Learned Skill was invoked, marks the ones
that have not been used for a fortnight as stale, and moves the ones ignored
for a month into
an archive they can be restored from; nothing is ever deleted. The Curator is
Hermes Agent's, copied where it fits — the pass runs on an interval rather than
on every session, a never-used skill gets a grace period, and a pinned skill is
left alone — while its LLM consolidation was left out, because a merge that
rewrites a lesson is a change nobody asked for. The pass runs at the start of a
session and says nothing when nothing changed, so a session that finds nothing
to do pays nothing for the finding.
