---
"@graview/core": patch
"@graview/ship": patch
"@graview/pages": patch
"@graview/react": patch
"@graview/tools": patch
"@graview/skills": patch
---

Security and reliability fixes. An AI conversation shared with the app's editors is read by the app's members who hold an editor role, and by whoever asked it. A person signed in on a shared link who is not a member (`Principal.linkVisitor`) is not one of the app's editors for it, whatever role the link gives them, on the store, through the seat headers and on a page handed the whole graph alike: the list of conversations, a record's threads, its touchpoints, Activity, an agent's `list_conversations` and the counts on a record. An agent reads one with the roles it acts with, bounded by its person's, as the store's sight already judged. A member holding the same role reads it as before, and a conversation shared with everybody is read by everybody as before. `mayReadShared` on `@graview/core/rooms` says whether a reader is shown one, and `talkSeenBy` now leaves out what it does not show. Held by unit tests of the core, ship, tools and the pages (`a-conversation-shared-with-editors-is-read-by-members`).

Compatibility: a principal with `linkVisitor`, or a visitor, is no longer served a conversation with the AI shared with the app's editors unless it asked it; a host must set `linkVisitor` on a principal signed in on a link who is not a member, as 0.2.26 already required, or that person is served it as a member. On a page handed the whole graph, `talkSeenBy` also leaves out such a conversation for a reader who holds no editor role, as the store's sight already did, and `mayReadToOwners` reads an agent's roles bounded by its person's. `mayReadShared` is new on `@graview/core/rooms`; `interactionsOf` on `@graview/core/catalog` takes an optional reader (`{ principal, policy }`) and, handed one, reads back only what that reader may read. The wire, stored formats, ops and primitives, derived tool names and input schemas, the declaration and check finding codes are unchanged.
