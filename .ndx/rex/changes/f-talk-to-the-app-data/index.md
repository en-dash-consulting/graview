---
id: "31722f44-795b-4ac8-bd05-d3f2a7611438"
type: "change"
title: "Talk to the app, the data half: host-supplied rooms with one switch, each message's intent and touchpoints, agents posting as themselves"
slug: "f-talk-to-the-app-data"
intent: "From HQ feature:f-talk-to-the-app (brief b-cloud-2026-12-01-talk-to-the-app; design agreed with Nick 2026-12-01: one Conversations setting per app, guess-and-switch, visitors off by default, reports reach the owners). Asks 1, 2 and 5 of the brief; the docked panel and Map lighting (asks 3 and 4) are a parallel build that reads what this one exports. Decided: the switch is a store option, talk (true or { rooms, visitors }), beside chat, folded in where the store opens (withTalk, talkedParts) so the server's store and the page's agree, and the declaration stays the author's. The standard set is everyone (a room for everybody, added only where the app has no room for the whole app), comments (about: '*', a thread on any record of a kind with no thread of its own) and owners (to: 'owners', each conversation seen by whoever began it and the app's editors, a request or a report). Intent is kept on the message, guessed without a model when it is said, switched by its author, a moderator or the host (set-message-intent, hidden from agents' tools like the other conversation controls). Touches (@ a record's whole name, links to a record's id) are kept on the message; an AI turn's changed records are read from its batches in the log. A request or a report reaches the owners through a subscription the host gives them (when.on requested): the framework does not know who a host's owners are."
acceptanceCriteria:
  - "talk: true gives an app that declares no room the standard rooms, merged with an app's own (its thread on a kind stands), custom rooms instead of the standard set, chat: false still wins, the declaration unchanged, the same schema each time (unit test a-host-supplies-the-standard-rooms-with-one-switch)"
  - "The room to the owners shows each conversation to whoever began it and the owners and holds only requests and reports; visitors say nothing by default and only a request or a report with visitors: limited (same test)"
  - "Each message carries the app's guess at its intent or the author's, switched by its author or the app and nobody else; a request or a report reaches a requested subscription (unit test each-message-says-what-it-is-and-what-it-touched)"
  - "touchpointsOf, threadTouchpoints and threadsTouching read about, @ and link mentions and an AI turn's batch changes, never a record the seat may not see, and nothing of a conversation with the AI not theirs (same test)"
  - "An agent posts in a room as itself, and its post-message tool takes intent where the host supplies talk (unit tests each-message-says-what-it-is-and-what-it-touched, an-agent-posts-in-the-hosts-rooms-saying-what-it-is)"
  - "A server that supplies talk says so in its state and a page over openRemote folds the same rooms in (unit test a-server-that-supplies-talk-opens-its-pages-with-the-same-rooms); mount and Embed pass talk to the store they make (unit test a-host-passes-talk-and-the-store-has-its-rooms)"
  - "The rooms harness still holds (pnpm verify rooms)"
priority: "high"
tags:
  - "rooms"
  - "embed"
  - "hq:feature:f-talk-to-the-app"
source: "Graview HQ feature:f-talk-to-the-app"
---
