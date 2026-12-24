# The header says what the session runs on

The model and the effort were nowhere in Herdr. A session's model can be changed
mid-conversation with `/model` and its effort with `/effort`, and the window said
nothing about either, so the only ways to know what a session was answering with
were to read its transcript or to ask the session itself — and the answer that
mattered most was the one nobody could see: a session left on a different model
from the one the rest of the work expects.

We decided that the pane's header carries the model and the effort of the session in
front. The header is the one strip in the window that is always on screen and that
belongs to the session being worked in, so that is where the answer belongs. The
to-do panel was ruled out because it is about the repository's to-dos, and the
sidebar was ruled out because its rows are about spaces, are already full, and a
row per space would answer a question nobody asked — which session is in front is
the question.

The facts are read from what Claude Code itself writes. Its transcript names the
model on every answer and the effort beside it, and the file it keeps for each
running session says which terminal that session is: the header shows the session
of the pane in front when that pane runs Claude Code, and the space's Claude session
when it does not, so the space in front always answers. Nothing is scraped off the
screen and nothing is guessed from a profile: the header says what the session is
actually doing.
