# Guidance comes from explicit commands and the Herdr panel

The Workflow State is surfaced by `/start`, `/next` and `/status` on demand, and by
the Herdr right panel, with no SessionStart hook injecting guidance into every
session. The user asked to be guided without having to remember the workflow, but
also wants the state visible where they already look; commands keep the behaviour
predictable and inspectable, and the panel keeps it continuously visible.
