# Herdr reaches Claude by asking, and not by pushing

The monitor is gone. Herdr's live feed reached Claude through an
`experimental.monitors` process whose stdout was delivered to every session as a
notification, and each notification woke the session and billed a model call: one
session saw 462 of them and about 27M cached-context tokens, most of them the
idle-to-working flapping of a busy session. The information was cheap to have and
expensive to receive. Herdr's state is now read when it is asked for — the MCP tool
`herdr_sessions` answers with every session and its status, `/pungitore-herdr:status`
reports it, and the panel mod shows the agents working in each space — and a question
that is asked is a question worth the tokens. This amends ADR-0011: the MCP server
stays, the push feed does not.

The alternative was to keep the monitor and make it quieter: report only `blocked` and
`done`, the two states that ask for something. It was rejected because the states that
matter are the ones that end the session, and a session that ends without the agent
reading the line has spent the tokens anyway; the useful moment is the one where
somebody asks "what is happening over there", and that is a tool call. The monitor
would come back if Herdr could filter the feed down to the events a person asked about
— a subscription that answers a question rather than a broadcast that wakes a session
— since then the push would carry news nobody wanted.

Nothing else changed: the plugin keeps the MCP server, the commands and the panel mod,
and the plugin no longer ships a `monitors/` directory, which is why
`claude plugin details pungitore-herdr` reports one component fewer.
