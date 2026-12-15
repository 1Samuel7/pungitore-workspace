# The window of a session follows the model

The three numbers that decide what a session costs — the model it runs on, how
hard it thinks and how much context it keeps before it compacts — were all
fixed in one place, so changing model left the window behind and a session on
the cheapest model kept the window of the dearest one. The provider serves a
million tokens of context and charges the window on every turn, so the window
is a budget decision and not a technical one, and it was moved into the
settings file as one window per model, under `modelSettings`, where Claude Code
reads it by the model the session runs on: the window follows the model instead
of being set and forgotten. The effort was left unpinned, because Claude Code
already sends `high` by itself and a pinned value would outrank both `--effort`
and `/effort` (ADR-0009), and the three aliases the model picker offers were
given the three real models — opus to M4, sonnet to M3, haiku to the flash
model — so `/model` has something true to choose between. The profiles
themselves live in one file, `~/.claude/profiles.json`, read by both the `cc`
command and the panel, so the terminal and the window cannot disagree about
what a profile is. Claude Code's own `/effort` command, the one the panel
types, saves the effort it sets as the default for new sessions, under a
lower-cased model id that matches in any case, so measuring a session leaves a
pin behind; that pin is Claude Code's, it is what `/effort` means when a
person types it too, and the panel does not write the settings file itself.
