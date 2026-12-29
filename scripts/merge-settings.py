#!/usr/bin/env python3
"""merge-settings.py — the shareable settings into the machine's own settings.

    merge-settings.py TEMPLATE SETTINGS KEY [--no-proxy]

The template is the half of the settings that travel with the workflow. The
key is the secret that does not: it is asked for at install time and it is
written here and nowhere else.

What the merge does:

  1. The machine's own settings are read, and a copy of them is kept beside
     the file with the date in its name.
  2. Everything the template carries is written over. What the machine had
     and the template does not carry is left alone: the plugins that are
     enabled, the marketplaces that are known, and whatever else the person
     configured for themselves.
  3. The key is written as both ANTHROPIC_API_KEY and ANTHROPIC_AUTH_TOKEN,
     because Claude Code reads one or the other.
  4. The file ends with permissions 600, because it holds a secret.

The file is written with a temporary name and moved into place, so a crash
halfway through cannot leave a machine with no settings at all.
"""
import json
import os
import shutil
import sys
import tempfile
import time


def merge(template, settings, key, no_proxy):
    env = dict(settings.get("env", {}))
    env.update(template.get("env", {}))
    if no_proxy:
        env["ANTHROPIC_BASE_URL"] = "https://api.minimax.io/anthropic"
    if key:
        env["ANTHROPIC_API_KEY"] = key
        env["ANTHROPIC_AUTH_TOKEN"] = key

    configs = dict(settings.get("pluginConfigs", {}))
    for plugin, value in template.get("pluginConfigs", {}).items():
        options = dict(configs.get(plugin, {}).get("options", {}))
        options.update(value.get("options", {}))
        configs[plugin] = dict(configs.get(plugin, {}), options=options)

    result = dict(settings)
    result["env"] = env
    result["pluginConfigs"] = configs
    for name, value in template.items():
        if name in ("note", "env", "pluginConfigs"):
            continue
        result[name] = value
    return result


def main(argv):
    if len(argv) < 4:
        sys.stderr.write("usage: merge-settings.py TEMPLATE SETTINGS KEY [--no-proxy]\n")
        return 2
    template_path, settings_path, key = argv[1], argv[2], argv[3]
    no_proxy = "--no-proxy" in argv[4:]

    with open(template_path, encoding="utf-8") as handle:
        template = json.load(handle)

    settings = {}
    if os.path.exists(settings_path):
        with open(settings_path, encoding="utf-8") as handle:
            settings = json.load(handle)
        stamp = time.strftime("%Y%m%d-%H%M%S")
        shutil.copy2(settings_path, settings_path + ".bak-" + stamp)

    merged = merge(template, settings, key, no_proxy)

    folder = os.path.dirname(os.path.abspath(settings_path))
    os.makedirs(folder, exist_ok=True)
    handle, temporary = tempfile.mkstemp(dir=folder, prefix=".settings-")
    try:
        with os.fdopen(handle, "w", encoding="utf-8") as out:
            json.dump(merged, out, indent=2, ensure_ascii=False)
            out.write("\n")
        os.chmod(temporary, 0o600)
        os.replace(temporary, settings_path)
    except Exception:
        if os.path.exists(temporary):
            os.unlink(temporary)
        raise
    os.chmod(settings_path, 0o600)
    print("   los ajustes quedaron en %s" % settings_path)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
