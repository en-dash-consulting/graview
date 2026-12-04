---
id: "80598ffd-9225-4e8a-ab61-19233bf53939"
type: "change"
title: "A person on a link who is not a member is served Talk as a visitor whatever the link's role"
slug: "f-talk-link-visitor-kept-out-of-owners-room"
intent: "From HQ feature:f-talk-link-visitor-kept-out-of-owners-room. Security and reliability fixes for Talk: a person on a link who is not a member is served Talk as a visitor whatever the link's role, as a visitor-kind or shared seat with a visitor key is. Their role still governs everything outside Talk."
acceptanceCriteria:
  - "A person on a link who is not a member is served only their own requests to the owners and the owners' answers in them, whatever the link's role, on the store (unit test)"
  - "The same holds on a page handed the whole graph, the room page and the Talk panel (unit test)"
  - "The same holds on a served store reached through the seat headers (unit test)"
  - "Such a person is not the owners' side of another's conversation, and the owners' acts there are refused them (unit test)"
  - "A member holding the same role is unaffected (unit test)"
priority: "high"
tags:
  - "core"
  - "ship"
  - "pages"
  - "talk"
  - "rooms"
  - "hq:feature:f-talk-link-visitor-kept-out-of-owners-room"
source: "Graview HQ feature:f-talk-link-visitor-kept-out-of-owners-room"
---
