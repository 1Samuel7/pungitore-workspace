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

Two things are read here that are not commands:

* A heredoc body is data, not commands: it is the text a command reads, not
  the text it runs. It is blanked out before the line is read, so that a
  commit message that reads like a command is not taken for one.
* A line that cannot be read raises `Unreadable`. A rule that admits no
  exception cannot rest on a reading that failed: the caller judges such a
  line by what it plainly mentions instead.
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

# The characters that quote a word.
QUOTES = ("'", '"')


class Unreadable(Exception):
    """A command line that cannot be read.

    The line is not judged by what it does not say: a line that cannot be
    read cannot be shown to be harmless.
    """


def _delimiter(text, start):
    """The delimiter of a heredoc, and where the reading of it ends.

    A delimiter is a word, quoted or bare: `<<'EOF'`, `<<"EOF"` and `<<EOF`
    all name the same delimiter, and a heredoc with no word after the `<<`
    is not a heredoc at all.
    """
    index = start
    while text[index : index + 1] in (" ", "\t"):
        index += 1
    char = text[index : index + 1]
    if char in QUOTES:
        end = text.find(char, index + 1)
        if end < 0:
            return "", start
        return text[index + 1 : end], end + 1
    end = index
    while end < len(text) and (text[end].isalnum() or text[end] == "_"):
        end += 1
    if end == index:
        return "", start
    return text[index:end], end


def _heredocs(text):
    """The heredocs of a text, and the quote left open at its end.

    The scan knows about quotes, because a `<<` inside one is two characters
    of a word and not the start of a heredoc.
    """
    heredocs = []
    quote = None
    index = 0
    length = len(text)
    while index < length:
        char = text[index]
        if quote is not None:
            if quote == '"' and char == "\\":
                index += 2
                continue
            if char == quote:
                quote = None
            index += 1
            continue
        if char == "\\":
            index += 2
            continue
        if char in QUOTES:
            quote = char
            index += 1
            continue
        if char == "<" and text[index + 1 : index + 2] == "<":
            after = index + 2
            strip_tabs = text[after : after + 1] == "-"
            if strip_tabs:
                after += 1
            delimiter, end = _delimiter(text, after)
            if delimiter:
                heredocs.append((delimiter, strip_tabs, index))
                index = end
                continue
        index += 1
    return heredocs, quote


def _blank_bodies(text, heredocs):
    """The text with the body of every heredoc blanked out.

    The lines of a body are emptied rather than removed, so that what is
    left of the command keeps its shape.
    """
    lines = text.split("\n")
    starts = []
    offset = 0
    for line in lines:
        starts.append(offset)
        offset += len(line) + 1
    blanked = set()
    cursor = 0
    for delimiter, strip_tabs, position in heredocs:
        operator = 0
        while operator + 1 < len(starts) and starts[operator + 1] <= position:
            operator += 1
        first = max(operator + 1, cursor)
        last = None
        for index in range(first, len(lines)):
            candidate = lines[index]
            if strip_tabs:
                candidate = candidate.lstrip("\t")
            if candidate.rstrip() == delimiter:
                last = index
                break
        if last is None:
            continue
        blanked.update(range(first, last + 1))
        cursor = last + 1
    if not blanked:
        return text
    out = list(lines)
    for index in blanked:
        out[index] = ""
    return "\n".join(out)


def strip_heredocs(command):
    """The command with the body of every heredoc blanked out.

    The scan is repeated, because a body can hold a quote that hides a
    heredoc further down the line: once the body is blanked out, the quote
    goes with it and the next heredoc can be seen.
    """
    text = command
    for _ in range(8):
        heredocs, _quote = _heredocs(text)
        if not heredocs:
            break
        blanked = _blank_bodies(text, heredocs)
        if blanked == text:
            break
        text = blanked
    return text


def tokenize(command):
    """The words of a command line, with the shell's operators among them.

    A newline is an operator, and it becomes one before the line is read: a
    newline inside a quoted string stays inside that string, because the
    quotes still hold it there.

    Raises `Unreadable` when the line cannot be read.
    """
    text = strip_heredocs(command)
    lexer = shlex.shlex(text.replace("\n", " ; "), posix=True, punctuation_chars=True)
    lexer.whitespace_split = True
    lexer.commenters = ""
    try:
        return list(lexer)
    except ValueError:
        # A quote that is never closed: the command cannot be read.
        raise Unreadable(command) from None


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
