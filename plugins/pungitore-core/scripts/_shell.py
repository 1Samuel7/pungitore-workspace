#!/usr/bin/env python3
"""Read a shell command line: the words, and the commands they make up.

    tokenize("git add -A && git commit -m wip")
        -> ['git', 'add', '-A', '&&', 'git', 'commit', '-m', 'wip']
    commands(tokenize("git add -A && git commit -m wip"))
        -> [['git', 'add', '-A'], ['git', 'commit', '-m', 'wip']]

Reading a command line is a reading of shell, and shell is not something to
hand-roll: the words, the commands they make up and the quotes they sit in
are all here. shlex does the quoting; this module only says where one command
ends and the next begins.

A redirection does not end a command — `echo x > TODO.md` is one command — so
the redirection operators are not separators.
"""
import shlex

# The characters that end a command.
#
# A redirection is not among them: `echo x > file` is one command, and the
# file it names belongs to it. Splitting there would put the target in a
# group of its own, where the command that wrote it is not.
OPERATORS = ";&|()"

# The redirection operators, and the operators that carry a file descriptor
# in front of them. A read redirection (`<`) is not in this list: reading a
# file is not writing one.
REDIRECTS = {">", ">>", ">|", "&>", "&>>"}


def tokenize(command):
    """The words of a command line, with the shell's operators among them.

    A newline is an operator, and it becomes one before the line is read: a
    newline inside a quoted string stays inside that string, because the
    quotes still hold it there.
    """
    lexer = shlex.shlex(command.replace("\n", " ; "), posix=True, punctuation_chars=True)
    lexer.whitespace_split = True
    lexer.commenters = ""
    try:
        return list(lexer)
    except ValueError:
        # A quote that is never closed: the command cannot be read, and what
        # cannot be read cannot be judged.
        return []


def commands(words):
    """The commands the words hold, each one a list of its own."""
    current = []
    for word in words:
        if word and all(char in OPERATORS for char in word):
            if current:
                yield current
            current = []
            continue
        current.append(word)
    if current:
        yield current
