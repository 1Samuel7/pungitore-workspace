# A repository is looked for before it is cloned, and the clone never asks a question

The script that says where a repository lands used to do the looking and the
cloning in one call, so the dialog could only say "Abriendo…" while both
happened, and a person whose repository had to be cloned waited with no way
of telling a lookup from a download — and a clone that asked for a passphrase
waited for an answer that was never coming, until the call timed out ten
minutes later and the verb said nothing at all about why. The script is now
asked twice: `--find` looks and only looks, and answers in a second, and
`--clone` clones. The verb says "Clonando…" while the clone runs, the lookup
has a timeout of a minute so a machine that cannot answer does not leave the
verb dead, and the clone is made over HTTPS with `gh`'s own credential helper
and with `GIT_TERMINAL_PROMPT=0` and `ssh -o BatchMode=yes`, so a machine
whose SSH key needs a passphrase can clone a repository and a machine that has
no key at all can too — and a clone that cannot happen fails at once instead
of waiting. A machine is not a person: the tools it runs are not asked
questions.
