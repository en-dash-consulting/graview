---
"@graview/core": patch
"@graview/hub": patch
"@graview/primitives": patch
---

What core and the hub return crosses a Workers RPC call again. 0.2.30 kept tables of names with no prototype, so a kind, a field or a role called `constructor` or `toString` is read as a name, and some of those tables reached what a host is handed: the document `editDocument`, `compileDocument`, `compileDocumentWithoutCheck`, `readDocument`, `appFrom` and `toDocument` return, the compiled app `serializeCompiled` makes, and the hub's `answerFacts` counts, `shapeOf` and `shapeSeenBy`. A Cloudflare Durable Object's RPC call copies only objects whose prototype is Object's, so Graview Cloud could no longer hand an app room's facts back to the hub or a document to `room.reload`. Now every one of them is plain data, the tables inside are still read by name, and so are the unread counts by room (`unreadFor`), the choice words (`choiceWords`) and who wrote each field (`writersBehind`); `graview check --previous` and the workbench's suggested acts read them by name. Held by unit tests of core (`what-core-hands-out-crosses-a-workers-rpc-call`) and of the hub (`what-the-hub-hands-out-crosses-a-workers-rpc-call`), each of which sends what it is handed through `v8.serialize` and back.

Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The JavaScript API: a document, a compiled app, facts and a shape are plain objects again, as before 0.2.30; a host that reads one of their tables by a name it did not get from the table itself reads it as its own property (`Object.hasOwn`), since a plain object answers `constructor` and `toString` whether it holds them or not.
