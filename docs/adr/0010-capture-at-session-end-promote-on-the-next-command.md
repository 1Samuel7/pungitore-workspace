# Capture at session end, promote on the next command

Capture is a deterministic script run by a `SessionEnd` hook: it reads the session
transcript and writes candidate lessons to the Staging Area without involving the
model. Promotion is a skill that runs when the next Orientation Command is invoked.

The split is forced by how hooks work. Hook output reaches the model only on
`UserPromptSubmit`, `UserPromptExpansion`, `SessionStart` and `PostModelSwitch`, so a
session-end hook cannot simply ask Claude to reflect. Reflecting at session end with
`asyncRewake` fights the shutdown path, and a `SessionStart` hook would reintroduce
precisely the injection we deliberately removed in ADR-0007. Splitting capture from
promotion keeps capture free of model cost and latency, keeps promotion reviewable,
and leaves a natural place to put the Staging Area's contents in front of you.
