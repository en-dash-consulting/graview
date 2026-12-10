---
id: "873dcd01-4d8e-4fd6-b37b-8cb6d742b75f"
type: "change"
title: "A member whose role sees records through a linked person sees them on the page, without a sight on the people kind"
slug: "f-via-sight-without-people-sight"
intent: "From HQ feature:f-via-sight-without-people-sight: a member whose role has a via sight on kinds linked to the people kind, and no sight on the people kind itself, got an empty page. The server serves the member the records the sight shows them, without their own person record or any link to it; the page's store, made from what was served with the app's policy (openRemote), judged the sight again, had no link left to read, and showed nothing. The checker said nothing. Done when such a member sees those records on the page as the server serves them, both for a seat whose id is the person's and for one bound to an existing person; nothing more is served than today (no other person's record, name or id); if that cannot hold without serving the member's own person record, the checker says so and names the own sight that fixes it; and a test covers the served store, not only seenBy."
acceptanceCriteria:
  - "A page opened with openRemote for a member whose role sees a kind only via a relation to the people kind, and does not see the people kind, shows the records the server served, for a seat whose id is the person's and for one bound to an existing person (ship unit test)"
  - "What the server serves that member names no other person's record, name or id, and no record the sight does not show them (same test)"
  - "Another seat judged on that member's page store reads the links as before and is shown nothing it does not link to (same test)"
  - "A store that holds the seat's own person record, a whole store and the host's store judge own and via sights by their links as before (the existing sight tests)"
priority: "high"
tags:
  - "core"
  - "sight"
  - "hq:feature:f-via-sight-without-people-sight"
source: "Graview HQ feature:f-via-sight-without-people-sight"
---
