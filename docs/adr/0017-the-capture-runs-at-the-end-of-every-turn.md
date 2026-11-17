# The capture runs at the end of every turn

The capture runs as a `Stop` hook as well as a `SessionEnd` hook. A session that is cut
off mid-turn never reaches its end: the `SessionEnd` hook does not fire, and the
statements of that session are lost without a word — a lesson that never existed. Running
the capture at the end of every turn means an abrupt exit loses at most the turn that was
running, and a clean exit loses nothing at all.

The capture had to become safe to run again, and it nearly did not. It writes one file per
session, so a second run would have overwritten the first and handed every candidate back
to the queue — a candidate that promotion had already dismissed would have waited again,
forever. The file is therefore written once and added to: the candidates already in it
keep their status, and only the statements that are not in it yet are staged. A capture
with nothing new leaves the file alone and says so.

The cost is a read of the transcript at the end of every turn, which is not free but is
bounded: the capture parses only the user turns, and it parses them in one go rather than
streaming them, because the shutdown budget is short and the difference is not marginal.
The `SessionEnd` hook was kept rather than replaced — the two hooks do the same thing,
and the second one is a no-op when there is nothing new to stage — so a session that ends
cleanly is captured exactly as before, and one that does not is captured anyway.
