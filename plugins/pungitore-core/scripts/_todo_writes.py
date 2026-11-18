#!/usr/bin/env python3
"""Find the writes to TODO.md in a Bash command line.

    _todo_writes.py --file <payload>

Prints one line for each file the command writes whose name is TODO.md.
Prints nothing when the command does not write one. A line that cannot be read
is judged by what it plainly mentions (ADR-0026): a line that names the file
and cannot be read cannot be shown to leave it alone.

Reading a command line is a reading of shell, and shell is not something to
hand-roll — `_shell.py` does the quoting and the splitting, and this module
says which of the commands it finds are writes, and which file each one
writes.

The limits are stated rather than hidden. A write this reader cannot see —
a script that writes the file from inside itself, `dd of=`, a command whose
effect depends on what is on disk (`git checkout .`) — is not judged. The
rule is on what the line names, not on what it would do.
"""
import os
import re
import sys

sys.dont_write_bytecode = True  # the install directory is not ours to litter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from _hook_input import load  # noqa: E402 - the reader sits beside this file
from _shell import REDIRECTS, Unreadable, commands, tokenize  # noqa: E402 - so is the shell reader

# The file the rule is about. The Write and Edit path matches the name, not
# the path, so a TODO.md anywhere is the canonical one.
NAME = "TODO.md"


def is_todo(word):
    """Whether a word names TODO.md, wherever it sits."""
    return os.path.basename(word.rstrip("/")) == NAME


def operands(words, options_with_value=()):
    """The words of a command that are files rather than options.

    An option that takes its value as a separate word (`-s 0`) takes the word
    after it with it, so that value is not mistaken for a file.
    """
    out = []
    skip = False
    for word in words:
        if skip:
            skip = False
            continue
        if word.startswith("-") and word != "-":
            if word in options_with_value:
                skip = True
            continue
        out.append(word)
    return out


def tee_targets(words):
    """tee writes to every file it is given."""
    return operands(words)


def sed_targets(words):
    """sed writes to its files only when it edits them in place."""
    in_place = any(word == "--in-place" or word.startswith("-i") for word in words)
    if not in_place:
        return []
    files = operands(words, options_with_value={"-e", "--expression", "-f", "--file"})
    if any(word in ("-e", "--expression", "-f", "--file") for word in words):
        return files
    # Without -e the first operand is the script, not a file.
    return files[1:]


def copy_targets(words):
    """cp and mv write to the file they are given last."""
    files = operands(words)
    return files[-1:] if files else []


def remove_targets(words):
    """rm removes every file it is given."""
    return operands(words)


def truncate_targets(words):
    """truncate empties every file it is given."""
    return operands(words, options_with_value={"-s", "--size"})


# The commands that write a file, and the file each of them writes.
WRITERS = {
    "tee": tee_targets,
    "sed": sed_targets,
    "cp": copy_targets,
    "mv": copy_targets,
    "rm": remove_targets,
    "truncate": truncate_targets,
}


def git_words(words):
    """The words of a git command, or None when the command is not git."""
    first = words[0]
    if first == "git" or first.endswith("/git"):
        return words[1:]
    return None


def git_targets(words):
    """The files a git command writes, when it names them.

    Only the two forms that name a path are read: `git checkout -- <path>`
    and `git restore <path>`. A git command that changes the working tree
    without naming a path — `git checkout .`, `git reset --hard` — writes
    whatever it finds, and that is not something a reader of a line can see.
    """
    rest = git_words(words)
    if rest is None:
        return []
    name = ""
    index = 0
    while index < len(rest):
        word = rest[index]
        if word == "--":
            break
        if word.startswith("-"):
            index += 1
            continue
        name = word
        index += 1
        break
    if name == "checkout":
        # Only the form with the separator names a file; without it, the word
        # is a branch, or a path git resolves for itself.
        tail = rest[index:]
        if "--" in tail:
            return tail[tail.index("--") + 1 :]
        return []
    if name == "restore":
        tail = rest[index:]
        staged = any(word == "--staged" for word in tail)
        worktree = any(word == "--worktree" for word in tail) or not staged
        if not worktree:
            # --staged on its own moves the file in the index, not on disk.
            return []
        return operands(tail)
    return []


def redirects(words):
    """The files the command writes by redirection."""
    out = []
    for index, word in enumerate(words):
        if word in REDIRECTS and index + 1 < len(words):
            out.append(words[index + 1])
    return out


def writes(words):
    """Every file the command writes."""
    out = []
    name = words[0] if words else ""
    base = os.path.basename(name)
    writer = WRITERS.get(base)
    if writer is not None:
        out.extend(writer(words[1:]))
    out.extend(redirects(words))
    out.extend(git_targets(words))
    return out


def mentions(command):
    """The files a line that cannot be read mentions.

    A line that cannot be read is judged by what it plainly names: the rule
    is about the file, and a line that names it and cannot be read cannot be
    shown to leave it alone.
    """
    out = []
    for word in re.split(r"\s+", command):
        name = word.strip("\"'`")
        if is_todo(name):
            out.append(name)
    return out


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
    index = 0
    while index < len(argv):
        if argv[index] == "--file" and index + 1 < len(argv):
            source = argv[index + 1]
            index += 2
            continue
        index += 1

    data = load(source)
    if not isinstance(data, dict):
        return

    command = field(data, "tool_input.command")
    if not command:
        return

    try:
        groups = list(commands(tokenize(command)))
    except Unreadable:
        for target in mentions(command):
            if is_todo(target):
                print(target)
        return

    for words in groups:
        for target in writes(words):
            if is_todo(target):
                print(target)


if __name__ == "__main__":
    main(sys.argv[1:])
