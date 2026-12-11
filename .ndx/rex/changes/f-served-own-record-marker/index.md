---
id: "222319d0-e209-4101-98e9-ed7495ea0a97"
type: "change"
title: "A member can fill in a kept field of their own record that is still empty"
slug: "f-served-own-record-marker"
intent: "From HQ feature:f-served-own-record-marker, left from f-via-sight-in-history-and-follows: where a sight keeps a field to a member's own records (own, via or mine) and the member may not see the people kind, the page could not tell the member's own record with that field unset from someone else's whose value was withheld, so it refused the member's write the host would take, and its form left the field out. The host now says, to that seat alone, which of the records it serves are its own, and the page judges by it."
acceptanceCriteria:
  - "A member whose kept field is unset on their own record (own through a via sight) may write it on the page, and the form offers it, for a seat whose id is the person's and one bound to an existing person (ship unit test through createStoreHandler and openRemote)"
  - "The same field on another person's record, withheld, is still refused on the page and not offered (same test)"
  - "Each seat is told only of its own records; a record not the seat's is never named, and a seat that sees its own person is told nothing (same test, comparing the served state of three seats)"
  - "What the page was told holds in the app as it stood (pastOf) and in a rehearsal (previewAll), and a record that became the member's after the page opened is the member's once a poll or the socket brings it (same test)"
  - "The wire change is additive: a reader that does not know the field ignores it, and a page on a host before it judges as before"
priority: "high"
tags:
  - "core"
  - "ship"
  - "sight"
  - "hq:feature:f-served-own-record-marker"
source: "Graview HQ feature:f-served-own-record-marker"
---
