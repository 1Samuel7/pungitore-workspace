# The stage comes from the artefacts

The orientation skill now says that the stage is read from the artefacts and
not from what the to-do item says it wants. A to-do that reads like test work
does not make the stage `tdd` when the tickets are missing: the tickets come
first, and the to-do is one of the tickets still waiting to be written.

This was found by the Eval Case, not by reading the skill. With a repository
that had a spec, a decision and no tickets, two of three runs named
`to-tickets` and one named `tdd`, and the one that named `tdd` said why: the
only open to-do item was "Write the eval suites", so the work looked like test
work. The rule "pick the earliest one still open" was in the skill and was
still overridden, because nothing said that the to-do's wording does not move
the stage. A stage that can be moved by a line of prose in a to-do list is not
a stage.
