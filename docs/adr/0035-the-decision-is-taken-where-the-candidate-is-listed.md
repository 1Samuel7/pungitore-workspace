# The decision is taken where the candidate is listed

The "Lessons to review" panel was a list and nothing more: each candidate was cut
at 240 characters with no way to read the whole of it, the only control was a
"Run the command" button whose output had to be read by eye, and the decision —
promote or dismiss — could not be taken there at all. The person had to leave the
panel and promote by hand.

We decided that the decision is taken where the candidate is listed. Clicking a
candidate opens it whole, and the card it sits on carries the fields the answer
is given with — the name the lesson is filed under, the line that says when to
read it, and the reason it is not a lesson — and the buttons that promote it or
dismiss it. The fields are prefilled from the statement, so the common case is
one click, and they are editable, so the name can be the one the person wants.
The "Run the command" button went: what it printed was the same list in more
words, and the panel now says more than it does.

The panel writes the lesson itself — the statement in the person's own words,
under a heading made of the name — and it writes it through the Learning Loop's
own script, with `promote` and `dismiss`, so the file that lands is the file the
script writes and the candidate's status is kept true for the next reader. This
does not replace the promote skill, which still judges a candidate that wants
more than the statement: the panel is the quick, human decision, and the skill is
the judgement. The script's own limits hold on what the panel may write — a name
that is lowercase and dashed, a description of sixty characters at most — and
what the script refuses is said where the decision was taken.

The panel holds the quick to-dos of a space (ADR-0027) and the dock holds the
lessons waiting (ADR-0028); a fact about the machine is the dock's business, and
the decision about a candidate is the panel's, because that is where the
candidate is.
