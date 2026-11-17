# Hard Rules are shell hooks, individually toggleable

The four Hard Rules — verify before a turn ends, never touch `.env`, never commit to
`main`, and edit `TODO.md` only through the to-do tool — are enforced by external hook
processes declared in each plugin's `hooks/hooks.json`, not by Claude Mods. A
PreToolUse `deny` holds in every permission mode, including `bypassPermissions`, and a
Stop hook exiting 2 prevents the turn from ending. That covers all four rules without
the in-process runtime a Mod introduces, and a failing script produces a message
rather than a dead session.

Each rule is switched independently through a `userConfig` boolean in the plugin
manifest, read by the hook through `${user_config.*}` in exec-form arguments and
edited with `claude plugin configure <plugin>`. A read-only `/pungitore-core:hard-rules`
command reports the current state. Toggleability is a requirement rather than a
convenience: a rule that blocks legitimate work is worse than no rule at all, and each
of the four has a legitimate reason to be off in a given repository.
