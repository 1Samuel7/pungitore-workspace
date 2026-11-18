# A line that cannot be read is judged by what it mentions

The reader of a Bash command line now reads a heredoc body as data. The body is
blanked out before the line is read, because the body of a heredoc is the text a
command reads and not the text it runs: a commit message that reads like a command is
a message. Before this, the words of a message were read as commands, and the reader
denied a commit whose message merely mentioned a commit, and a commit whose message
named a file to remove.

A line that cannot be read is no longer read as a line with nothing in it. When the
quote in a command never closes, the reader raised the error and swallowed it, and the
guard concluded that the line held no commit and no write — so a commit whose message
held an apostrophe reached main while the guard ran and allowed it, which is the same
failure ADR-0015 recorded for the pattern that came before the reading. Such a line is
now judged by what it plainly mentions: the shape of a commit and the repository it
names, and the file the rule is about. A Hard Rule admits no exception, and a rule
whose enforcement rests on a reading that failed is a rule that failed. The cost of
that is known and is paid on purpose: a line that cannot be read and names TODO.md is
treated as one that writes it, because a line that cannot be read cannot be shown to
leave the file alone. The limits that remain are still stated rather than hidden — a
command run through `bash -c "..."` or inside `$(...)` is not read — because the same
holds of a rule meant to prevent accidents: it is worth more when it says where it
ends.
