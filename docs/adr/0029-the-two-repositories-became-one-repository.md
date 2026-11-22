# The Herdr setup and the plugins live in one repository

The Herdr setup — the mods, the layout, the themes, the key bindings and the
settings — lived in a repository of its own, and the two `pungitore-` mods were
copied by hand from the plugin repository into it, so the same code existed in
two places and a change to one of them had to be made in both, in the same
commit, or the two drifted apart. The open to-do in the plugin repository said
so, and the reason was not tidiness: a person, or a later version of the same
person, could not install the whole project from one place. The setup now lives
inside the plugin, at `plugins/pungitore-herdr/`, in a repository that also holds
the marketplace, and the copy has a single source of truth. Both histories came
along with it, so nothing written before is unreachable and nothing was lost in
the move. The whole repository is Apache-2.0 — the licence the Herdr mods were
already under — so one project has one licence and one NOTICE instead of two
sets of terms for two halves of the same thing.
