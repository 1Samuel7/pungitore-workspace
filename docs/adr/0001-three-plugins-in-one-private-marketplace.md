# Three plugins in one private marketplace

We ship our personal tooling as a private GitHub marketplace containing three
plugins — `core-workflow`, `herdr-bridge` and `learning-loop` — rather than one
bundle or three separate repositories. Splitting them lets the Learning Loop, the
riskiest component, be enabled or disabled without losing the workflow, and lets
each part version independently while still installing from a single marketplace.
