# The Staging Area is found by its marker, not by an environment variable

Promotion runs as a skill, and the script it calls finds the Staging Area by
scanning the plugin data directories for the files carrying its marker comment
rather than by reading a path handed to it. The reason is that
`${CLAUDE_PLUGIN_DATA}` exists only on the plugin's own side of the fence: Claude
Code exports it to the plugin's hooks and MCP servers, but not to the commands a
skill runs through the Bash tool, and a skill's Markdown body cannot see it
either. Capture, which is a hook, has that variable. Promotion, which is a skill,
does not. Since the two halves have to meet somewhere, the meeting point has to
be something both can see — the filesystem.

The marker is the contract and the directory is an accident of layout. If the
data directory moves, or the plugin's id changes, the scan still finds the
staging files as long as they carry the marker, and a file that carries no
marker is not staging material whatever directory it sits in. The alternative
— writing the staging path into a file the skill can read, or duplicating the
path into the skill's body at install time — was not adopted because both
introduce a second copy of the truth that can go stale, and the failure would
be silent: promotion would report an empty Staging Area while the lessons sat
in a directory nobody looked at.
