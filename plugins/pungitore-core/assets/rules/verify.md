# Verify before reporting done

Before ending a turn that changed code, run the project's verify command —
typecheck first, then tests — and report the result.

The project's own command is discovered from `.pungitore/verify.sh`, then
`package.json`, `Makefile`, `justfile`, `pytest`, `cargo`, `go`. To name your own,
put it in `.pungitore/verify.sh` at the repository root.

If verification fails, fix it before saying the work is done. If it fails for a
reason unrelated to your change, say so plainly and say what you ran instead.
