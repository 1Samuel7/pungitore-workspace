---
description: Show which Hard Rules are on and how to turn them off
allowed-tools: Bash
effort: low
---

The four Hard Rules are enforced by hook processes in this plugin. Each is switched
independently through the plugin's own configuration.

Run:

```bash
claude plugin configure pungitore-core@pungitore-workspace --json
```

The plugin id is `name@marketplace`; the bare name is rejected.

Report one line per rule — the rule, whether it is on, and what it does:

| Rule | What it does |
|---|---|
| `verifyBeforeEnd` | A turn may not end while typecheck or tests fail. |
| `noSecretFiles` | Writing or editing `.env` and other credentials is denied. |
| `noCommitToMain` | `git commit` on `main` or `master` is denied. |
| `todoMdThroughTool` | Editing `TODO.md` by hand is denied; the to-do tool writes it. |

Then give the two ways to change one, and say that both need a restart to apply:

```bash
claude plugin configure pungitore-core@pungitore-workspace
```

is interactive. For a single option, without a prompt:

```bash
echo '{"noSecretFiles":"false"}' | claude plugin configure pungitore-core@pungitore-workspace --values-stdin
```

The key is the option name and the value is the string `"true"` or `"false"`.

Report only. Change nothing.
