# Hard Rules are shell hooks, individually toggleable

The four Hard Rules — verify before a turn ends, never touch `.env`, never commit to
`main`, and edit `TODO.md` only through the to-do tool — are enforced by external hook
processes declared in each plugin's `hooks/hooks.json`, not by Claude Mods. A
PreToolUse `deny` holds in every permission mode, including `bypassPermissions`, and a
Stop hook exiting 2 prevents the turn from ending. That covers all four rules without
the in-process runtime a Mod introduces, and a failing script produces a message
rather than a dead session.

Each rule is switched independently through a `userConfig` boolean in the plugin
manifest, edited with `claude plugin configure <plugin>@<marketplace>`. The hook reads
the toggle from the `CLAUDE_PLUGIN_OPTION_<KEY>` environment variable that Claude Code
exports to every hook process, and falls back to the stored configuration in
`settings.json`. The obvious mechanism — a `${user_config.*}` placeholder in the
hook's `args` — was tried and abandoned: when the placeholder's value is unset Claude
Code drops the whole hook without a word, so a rule that was supposed to be off
silently stopped existing, and the same thing happens to a rule that was supposed to be
on. A read-only `/pungitore-core:hard-rules` command reports the current state.
Toggleability is a requirement rather than a convenience: a rule that blocks legitimate
work is worse than no rule at all, and each of the four has a legitimate reason to be
off in a given repository.
