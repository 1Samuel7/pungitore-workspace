# The promotion is one skill, not a command that points at it

The promotion ships as a skill alone. A plugin command and a plugin skill live in the
same namespace: the command `promote` and the skill `promote` are one name, and the
command won. The Skill tool answered `pungitore-learning:promote` with the command's
body — three lines that ask the model to load the `pungitore-learning:promote` skill —
so the model went looking for the skill, read `SKILL.md` from disk, and found the
`${CLAUDE_PLUGIN_ROOT}` the harness expands in a skill body exactly as it is written.
It then spent its turns hunting for the plugin root instead of promoting anything, and
the core's Orientation Commands, which tell the model to load that same skill, sent it
down the same path. The command was deleted: a skill is already a command, and
`/pungitore-learning:promote` still runs it for the person while the Skill tool runs it
for the model.

The alternative was to rename the skill instead and keep the command as the door, which
would have left two names for one thing and put the shadowed half in the skill list,
where it can never be reached. The third option — to make the command carry the whole
flow and drop the skill — would have put the judgement in a place that is loaded only
when a person asks for it, and the judgement is the part of the Learning Loop that has
to be the same every time.
