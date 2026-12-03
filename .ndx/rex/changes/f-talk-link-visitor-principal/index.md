---
id: "2edd4e78-42d0-45a8-9abe-3e3769e2531c"
type: "change"
title: "A host can mark a signed-in person on a link as a visitor for Talk"
slug: "f-talk-link-visitor-principal"
intent: "From HQ feature:f-talk-link-visitor-principal. talk.visitors covers only visitor-kind and shared seats; post-message's visitor check reads by.visitor, which actingSeat sets only for those. A person signed in on a link (not a member) holds the link's role and so counts as a participant. Ask: a principal flag a host sets for 'on the link, not a member', read by Talk's visitor limits."
acceptanceCriteria:
  - "A principal the host marks as on the link and not a member is held to talk.visitors' limits when posting (unit test)"
  - "A member holding the same role is not (unit test)"
priority: "medium"
tags:
  - "core"
  - "talk"
  - "rooms"
  - "hq:feature:f-talk-link-visitor-principal"
source: "Graview HQ feature:f-talk-link-visitor-principal"
---
