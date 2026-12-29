# To-dos

`TODO.md` in the repository root is the source of truth for outstanding work.

Change it through the to-do tool, never by hand — a direct edit is blocked by a
Hard Rule:

    "${CLAUDE_PLUGIN_ROOT}/scripts/todo.sh" add "<what remains>"
    "${CLAUDE_PLUGIN_ROOT}/scripts/todo.sh" done "<what is finished>"
    "${CLAUDE_PLUGIN_ROOT}/scripts/todo.sh" list

Herdr's panel renders a mirror of it. The to-dos travel with the repository and
survive Herdr being closed.
