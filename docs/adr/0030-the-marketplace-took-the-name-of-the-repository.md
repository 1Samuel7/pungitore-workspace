# The marketplace took the name of the repository

The marketplace was registered under a name of its own, `pungitore`, while the
repository it lived in was called something else, so the name of a plugin named
two things that a person had to keep apart: the marketplace it was installed
from and the repository behind it. A plugin's id read `pungitore-core@pungitore`
and said nothing about where it came from. The marketplace took the repository's
name, `pungitore-workspace`, so the ids name the one thing they refer to and
the repository and the marketplace cannot drift apart. The cost was paid once:
every plugin id changed, so the three plugins have to be installed again and the
enabled-plugin and plugin-config keys in the settings file have to be rewritten,
and the Learning Loop's `created_by` marker was left alone, because it names the
project's own learning records and not the marketplace.
