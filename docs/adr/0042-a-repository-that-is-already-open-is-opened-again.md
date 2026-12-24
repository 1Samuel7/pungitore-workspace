# A repository that is already open is opened again and not cloned a second time

The script that says where a repository lands looks first in the projects root
of the machine and then in the folders the open spaces of that machine stand
in, and a repository that is found in one of them is opened there — the space
that holds it is brought to the front — instead of being cloned a second time
into the projects root. The folder of a space is not always the root of its
checkout, and a space can stand in a checkout whose folder is not named after
the repository at all, so the folders of the open spaces are asked about by
their remote as well; a space whose folder is inside the checkout counts as
that checkout, because it is the same repository seen from further in. A
second copy of a repository is a directory the person did not ask for, and
the promise the glossary makes — that a repository which is open is opened
again and never cloned twice — could not be kept without asking the open
spaces.
