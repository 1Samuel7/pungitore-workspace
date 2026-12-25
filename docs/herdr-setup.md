# The Pungitore Herdr setup

My custom [Herdr](https://herdr.dev) setup: the mods I wrote, the layout they
live in, the themes and the key bindings that go with them.

Herdr is the runtime your coding agents live on — terminals and coding agents
that keep running. The setup is the personal layer on top of it: what the
window looks like, what the sidebar says, and what the panels show.

It lives inside the `pungitore-herdr` plugin, in this repository, at
`plugins/pungitore-herdr/`. The plugin installs it; the root `install.sh`
installs it without the plugin. Both read the same files, so the two paths
cannot drift apart.

## The mods

Twelve mods, each with a recipe: a brief another agent could build the mod from,
and a screenshot of what it looks like. The recipes are the point — they say
what the mod shows, how it behaves, what it is built from, what trips you up
when you build it, and how you know it works.

| Mod | What it is | Recipe |
|---|---|---|
| [`herdr-spaces`](../plugins/pungitore-herdr/mods/herdr-spaces) | The spaces list in the sidebar: every space a solid block of the colour of its project, grouped by machine, with the agents working in it under the space, in that colour a shade darker | [recipe](../plugins/pungitore-herdr/mods/herdr-spaces/RECIPE.md) |
| [`herdr-agents`](../plugins/pungitore-herdr/mods/herdr-agents) | The standalone agents list — kept, but no longer in the layout: the agents live under their space | [recipe](../plugins/pungitore-herdr/mods/herdr-agents/RECIPE.md) |
| [`herdr-dock`](../plugins/pungitore-herdr/mods/herdr-dock) | The strip at the foot of the sidebar: the theme, how much of the plan is left, and the candidate lessons waiting for a decision | [recipe](../plugins/pungitore-herdr/mods/herdr-dock/RECIPE.md) |
| [`herdr-tabs`](../plugins/pungitore-herdr/mods/herdr-tabs) | The tab bar, the active tab in the colour of its space, and the buttons that pick the right-hand panel | [recipe](../plugins/pungitore-herdr/mods/herdr-tabs/RECIPE.md) |
| [`herdr-pane`](../plugins/pungitore-herdr/mods/herdr-pane) | The header on every pane: the program, the folder, the model and the effort of the session in front, the agent's state | [recipe](../plugins/pungitore-herdr/mods/herdr-pane/RECIPE.md) |
| [`herdr-menu`](../plugins/pungitore-herdr/mods/herdr-menu) | The space context menu: rename, pin, icon and colour, a new session | [recipe](../plugins/pungitore-herdr/mods/herdr-menu/RECIPE.md) |
| [`herdr-look`](../plugins/pungitore-herdr/mods/herdr-look) | The dialog that gives a space its icon and its colour | [recipe](../plugins/pungitore-herdr/mods/herdr-look/RECIPE.md) |
| [`herdr-panel`](../plugins/pungitore-herdr/mods/herdr-panel) | The popup that picks the theme, the one that shows the plan's usage, and the one that lists the lessons waiting for a decision | [recipe](../plugins/pungitore-herdr/mods/herdr-panel/RECIPE.md) |
| [`pungitore-panel`](../plugins/pungitore-herdr/mods/pungitore-panel) | The to-do panel: the shown space's repository name and next to-do, mirrored from its `TODO.md`, the button that opens the star map, and the quick to-dos typed by hand | [recipe](../plugins/pungitore-herdr/mods/pungitore-panel/RECIPE.md) |
| [`pungitore-sky`](../plugins/pungitore-herdr/mods/pungitore-sky) | The star map: a window over the workspace that draws a repository's to-do file as a sky of stars and constellations, with a card that acts on a picked star | [recipe](../plugins/pungitore-herdr/mods/pungitore-sky/RECIPE.md) |
| [`pungitore-confirm`](../plugins/pungitore-herdr/mods/pungitore-confirm) | The dialog a to-do opens: the message can be changed before it goes out, and the session it starts is sandboxed | [recipe](../plugins/pungitore-herdr/mods/pungitore-confirm/RECIPE.md) |
| [`herdr-models`](../plugins/pungitore-herdr/mods/herdr-models) | The Modelos panel: the model profiles, what a session costs, and the two ways to use one | [recipe](../plugins/pungitore-herdr/mods/herdr-models/RECIPE.md) |
| [`herdr-pungitore`](../plugins/pungitore-herdr/mods/herdr-pungitore) | The Pungitore menu: the commands of the setup and the skills of Matt Pocock, each one a button that writes itself into the terminal | [recipe](../plugins/pungitore-herdr/mods/herdr-pungitore/RECIPE.md) |
| [`herdr-repos`](../plugins/pungitore-herdr/mods/herdr-repos) | The Repository Picker: the person's own GitHub repositories, and the space one of them becomes | [recipe](../plugins/pungitore-herdr/mods/herdr-repos/RECIPE.md) |

Five of them — `herdr-agents`, `herdr-menu`, `herdr-pane`, `herdr-spaces` and
`herdr-tabs` — are modified copies of mods Herdr ships, and each says so in
its `mod.json` under `cloned_from`. See [NOTICE](../NOTICE).

The two `pungitore-` mods used to be written in the plugin repository and
copied here by hand, so the copy this repository installed and the copy the
plugin installed could drift apart. There is one copy now, and it is the one
the plugin installs (ADR-0029).

## The rest

- [`layouts/herdr.json`](../plugins/pungitore-herdr/workspace/layouts/herdr.json) — the
  layout: a 268px sidebar with the spaces list — the agents live under their space in
  it — the tab bar across the top of the work area, so the window buttons stay in the
  corner of the window — the panes in the middle, and the right-hand column with the
  Files, Changes and To-dos panels, one of them at a time.
- [`themes/`](../plugins/pungitore-herdr/workspace/themes) — `tron-blue` and
  `tron-orange`, the two of Herdr's themes I keep coming back to.
- [`keys.json`](../plugins/pungitore-herdr/workspace/keys.json) — the key bindings.
- [`settings.json`](../plugins/pungitore-herdr/workspace/settings.json) — zoom, sounds,
  appearance.

## The to-dos

The To-dos panel is the third tab of the right-hand column, and it holds two
lists about the space in front:

- **This repository** — the next open to-do of the repository the space works
  in, read from its `TODO.md`. That file is the truth: the panel mirrors it.
  Clicking the to-do opens the chat dialog. Under it, the button **Open the
  star map** opens a window over the workspace where the whole file is a sky:
  every open to-do is a star, to-dos linked with an indented `→` line sit
  together in a constellation, a done to-do is a faint star, and picking a star
  opens a card that sends it to the chat dialog, edits it, moves it to the top
  or bottom, marks it done, drops it or links it to another star through the
  to-do tool.
- **Quick to-dos** — what you type by hand, kept by Herdr and not written into
  the repository. A quick to-do is a seed: a session refines it and writes the
  deeper to-do into the repository's `TODO.md`.

The notes dialog that used to hold these is gone: the quick to-dos live in the
panel instead, and a space's icon and colour are only in its own menu.

## Installing it

Send someone this link — <https://github.com/1Samuel7/pungitore-workspace> — and
they can get this exact setup with one command. Herdr reads everything from
`~/.config/herdr-app` (`HERDR_APP_HOME` picks another):

```sh
git clone https://github.com/1Samuel7/pungitore-workspace.git
cd pungitore-workspace
./install.sh
```

The script copies the mods, the layout, the themes, the keys and the settings
into Herdr's home, keeps a copy of what was there before in a timestamped
folder, and leaves mods of your own alone. Herdr has to be running for the new
layout to show up.

Then switch to the layout:

```sh
herdr-app do layout.switch '{"name": "herdr"}'
```

or pick it in the menu. Herdr applies layout and key changes live; mods reload
themselves as you edit them.

From inside Claude Code, with the plugin installed, `/pungitore-herdr:install-setup`
does the same thing and reads the same files.

By hand, without the script:

```sh
cd plugins/pungitore-herdr
cp -r mods/* ~/.config/herdr-app/mods/
cp workspace/layouts/herdr.json ~/.config/herdr-app/layouts/
cp workspace/themes/* ~/.config/herdr-app/themes/
cp workspace/keys.json workspace/settings.json ~/.config/herdr-app/
```

Herdr's own mods — `agents`, `tabs`, `pane`, `spaces`, `menu`, `files`,
`changes` and the rest — are not in this repository. They come with Herdr, and
copying them here would only ship a stale copy of someone else's work.

## What it needs

- **Herdr** — [herdr.dev](https://herdr.dev). The mods here are written against
  the shipped ones of version 0.1.16, and each says so in its `mod.json`.
- **`mmx` on `PATH`, with a MiniMax key in `~/.mmx/config.json`** — only for
  the strip at the foot of the sidebar, which shows how much of the plan is
  left. Without it that strip reads "No plan"; everything else works.
- **Nothing else.** The rest of the setup is this repository.

The mods here borrow a few files from Herdr's shipped ones: `herdr-dock`'s
`palette.svg` and `herdr-pane`'s and `herdr-tabs`' window art, and
`workspace-chrome`'s `check.svg` and `spinner.svg`. Those come with Herdr too.

## Sharing a mod

Each mod is a folder with `main.js`, `mod.json`, a `RECIPE.md` and a
`preview.png`, which is the shape Herdr's own sharing uses: a repository with
the topic `herdr-mod` shows up at [herdr.dev/mods](https://herdr.dev/mods)
within the hour.

## Licence

Apache License 2.0 — see [LICENSE](../LICENSE). The mods derived from Herdr's
shipped ones stay under that licence; see [NOTICE](../NOTICE) for which is which.
