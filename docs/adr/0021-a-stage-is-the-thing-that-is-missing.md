# A stage is the thing that is missing

The orientation skill's table now says that a stage is the artefact that is
**missing**, not the one already behind the work: a repository with a spec and
no tickets is in `to-tickets`, because the spec is done and the tickets are not.
Before this, the table read the other way round — "a spec exists, the tickets
do not" pointed at `to-spec` — which contradicted the rule beneath it, that the
earliest stage still open is the one to name. A repository that had passed the
spec stage was told to write a spec again.

The contradiction was invisible in the prose and loud in the measurement: the
Eval Case that asks the plugin to name the stage scored differently from run to
run, because the same facts could be read two ways and the model chose
differently each time. Fixing the table made the case answer the same way
three times, which is the only reason to trust a number that is read off a
model.
