#!/usr/bin/env python3
"""Find the commits in a Bash command line.

    _git_commits.py --file <payload> [--cwd <dir>]

Prints one line for each `git commit` in the command: the directory the commit
would land in. A command that names a repository — `git -C /path commit` —
lands in that one; a command that names none lands in the directory the
session is working in.

Prints nothing when the command holds no commit. A line that cannot be read is
judged by what it plainly mentions (ADR-0026): a rule that admits no exception
cannot rest on a reading that failed.

Reading a command line is a reading of shell, and shell is not something to
hand-roll: the words, the commands they make up and the quotes they sit in
are all here. The limits are stated rather than hidden — a command run
through `bash -c "..."` or inside `$(...)` is not read, because the command
that would commit is not named in the line.
"""
import os
import re
import sys

sys.dont_write_bytecode = True  # the install directory is not ours to litter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from _hook_input import load  # noqa: E402 - the reader sits beside this file
from _shell import Unreadable, commands, tokenize  # noqa: E402 - the shell reader sits beside it

# The options git takes before the subcommand whose value is a separate word.
# They are read as a pair, so that the subcommand behind them stays visible:
# `git -c name=value commit` is a commit, and so is `git -C /path commit`.
OPTIONS_WITH_VALUE = {"-c", "--exec-path", "--namespace", "--config-env"}

# The shape of a commit, read as plain text, for a line that cannot be read.
# A single-letter option is taken with the word after it, because that is
# how the options git takes a value for are written.
COARSE_COMMIT = re.compile(
    r"(?<![A-Za-z0-9_.-])git(?:\s+(?:-[A-Za-z]\s+\S+|-[^\s]+))*\s+commit(?![A-Za-z0-9_-])"
)
COARSE_REPOSITORY = re.compile(r"(?:^|\s)-C\s+(\S+)")


def git_words(words):
    """The words of a git command, or None when the command is not git."""
    first = words[0]
    if first == "git" or first.endswith("/git"):
        return words[1:]
    return None


def subcommand(words):
    """The subcommand of a git command, and the repository it names."""
    repo = ""
    index = 0
    while index < len(words):
        word = words[index]
        if word == "-C" and index + 1 < len(words):
            repo = words[index + 1]
            index += 2
            continue
        if word.startswith("--git-dir="):
            repo = word.split("=", 1)[1]
            index += 1
            continue
        if word in OPTIONS_WITH_VALUE:
            index += 2
            continue
        if word.startswith("-"):
            index += 1
            continue
        # The first word that is not an option is the subcommand.
        return word, repo
    return "", repo


def resolve(repo, working):
    """The directory a commit lands in: the one it names, or the working one.

    A repository that cannot be found is judged as if the command had named
    none: the rule is on, and a path that does not exist is not a place a
    commit can land.
    """
    if not repo:
        return working
    path = os.path.expanduser(os.path.expandvars(repo))
    if not os.path.isabs(path):
        path = os.path.join(working, path) if working else path
    return path if os.path.isdir(path) else working


def coarse_repositories(command, working):
    """The directories a commit in a line that cannot be read would land in.

    A line that cannot be read is judged by what it plainly mentions: the
    shape of a commit, and the repository it names. A rule that admits no
    exception cannot rest on a reading that failed.
    """
    for segment in re.split(r"[;&|\n]+", command):
        if not COARSE_COMMIT.search(segment):
            continue
        named = COARSE_REPOSITORY.search(segment)
        yield resolve(named.group(1), working) if named else working


def repositories(command, working):
    """The directory each commit in the command would land in."""
    try:
        words = tokenize(command)
    except Unreadable:
        yield from coarse_repositories(command, working)
        return
    for group in commands(words):
        rest = git_words(group)
        if rest is None:
            continue
        name, repo = subcommand(rest)
        if name != "commit":
            continue
        yield resolve(repo, working)


def field(data, path):
    """One field of the payload, or an empty string."""
    current = data
    for part in path.split("."):
        if isinstance(current, dict) and part in current:
            current = current[part]
        else:
            return ""
    return current if isinstance(current, str) else ""


def main(argv):
    source = None
    working = ""
    index = 0
    while index < len(argv):
        if argv[index] == "--file" and index + 1 < len(argv):
            source = argv[index + 1]
            index += 2
            continue
        if argv[index] == "--cwd" and index + 1 < len(argv):
            working = argv[index + 1]
            index += 2
            continue
        index += 1

    data = load(source)
    if not isinstance(data, dict):
        return

    working = field(data, "cwd") or working
    for repo in repositories(field(data, "tool_input.command"), working):
        print(repo)


if __name__ == "__main__":
    main(sys.argv[1:])
