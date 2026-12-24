# The list of repositories comes from gh on the machine that runs Herdr

The repositories a person works on live on GitHub, but the work happens in a
space of Herdr, and until now the two were joined by a person typing a path.
We decided that the list of the person's own repositories is read with `gh repo
list` on the machine that runs Herdr, and that the list is asked of the
destination machine only when `gh` on this one cannot answer — which happens
when it is missing or not authenticated. The list is one list for one account,
and both machines are authenticated as the same account, so asking once is
enough; asking each machine would make the panel's contents depend on the
machine that happens to be chosen, for no gain. The GitHub API with a token of
our own was ruled out because it would be a second source of truth about who
the person is, next to the `gh` credential that already exists on both
machines, and a token of our own is one more secret to keep.
