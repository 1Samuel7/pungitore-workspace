---
description: Install the Herdr setup into Herdr
allowed-tools: Bash
effort: low
---

Install the Herdr setup into Herdr: the mods (the panel, the dialog a to-do
opens before it is sent, and the rest of the setup), the layout, the themes,
the key bindings and the settings.

Run:

```bash
"${CLAUDE_PLUGIN_ROOT}/scripts/install-setup.sh"
```

Report what it printed, including where the previous copies were kept. If it
fails, say what it printed and stop — do not try to install the setup any
other way.

Herdr reloads a mod when its files change, so the panel appears on the right
without a restart. The layout, the keys and the settings are applied by the
app as they change. Say that.
