---
"@graview/core": patch
"@graview/ship": patch
"@graview/pages": patch
"@graview/skills": patch
---

Security and reliability fixes for Talk. A person signed in on a shared link who is not a member (`Principal.linkVisitor`) is a visitor to Talk whatever role the link gives them: in a room to the owners they are served their own requests and the owners' answers in them, on the store, through the seat headers and on a page handed the whole graph alike, and the owners' part of a conversation is not theirs. Their role still governs everything outside Talk. A member holding the same role reads, answers and moderates the room to the owners as before, and a store serves the same account on a link and as a member apart. `TalkSeat` on `@graview/core/rooms` says `linkVisitor` where `talkSeatOf` reads it. Held by unit tests of the core, ship and the pages (`a-person-on-a-link-is-a-visitor-to-talk-whatever-the-links-role`).

Compatibility: a principal with `linkVisitor` is served Talk as a visitor whatever its role: in a room to the owners it reads only its own conversations, may answer only those, and `set-request-status`, `hide-message` and a room's `moderate` roles there are refused it (`forbidden`). A room's `moderate` roles in a room to the owners are likewise not a visitor's or a shared seat's, and `mayRemove` says so for a `TalkSeat` with `visitor` or `linkVisitor`. A record's page and the Talk panel read the conversations that named a record, and the thread an answer replies to, as the seat may read the room to the owners; `TalkStore` takes an optional `policy` for it. The wire, stored formats, ops and primitives, derived tool names and input schemas, the declaration and check finding codes are unchanged.
