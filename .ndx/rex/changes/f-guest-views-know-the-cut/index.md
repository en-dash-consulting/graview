---
id: "50cca82a-9dbb-42fe-8950-760e47ac307b"
type: "change"
title: "A guest view of many is told the total, where it was cut and as of which seq, and may ask for more"
slug: "f-guest-views-know-the-cut"
intent: "From HQ feature:f-guest-views-know-the-cut, 0.3.x priming for larger apps (docs/larger-apps.md, section 7 item 8; D3 and D5). A worker view is handed at most limits.records records at once (VIEW_RECORDS_MOST, 20,000, as many as an app holds by default, so no view of an app within the default is cut), in the order it was always handed them. Its props gain total { count, exact } (exact false where a host kind's window was cut, so the graph holds only a lower bound), cut (fewer handed than its sight holds) and asOf (the store's servedSeq); a frame guest is told the same of what its face handed it, uncut. Where records are left, props.more is a cursor the view's host minted for that view and its seat and keeps (more.ts); graview.more(cursor) asks for the next page, at most limits.moreRecords (500), read through the seat's sight exactly as the first page (workerViewPage over seenBy), with the links among what the view holds, and its records' choices, occurrences, cites and linked records. A cursor names the last record handed and its place: a page carries on after that record, or at its place where it is gone; one from a seq the app has moved past answers from the new seq, said moved, rather than recounting. A cursor not minted by this host, too old, or minted for another seat is refused in a sentence. Each page asked for stays handed: the next push hands them all. A headless run hands no page after its props. Code: packages/guest/src/host/manifest.ts (workerViewPage), host/more.ts, host/session.ts, host/view.ts, worker/view-global.ts, protocol.ts."
acceptanceCriteria:
  - "A view handed fewer records than its seat's sight holds is told cut and the total; one whose records all fit is told cut false (guest unit test)"
  - "more returns the next page as the seat sees it and never a record its sight hides (guest unit test, red with the sight read removed)"
  - "A cursor from another seat, one never minted or one whose seat is no longer looking is refused; a cursor from a stale seq answers from the new seq, said moved (guest unit test, red without the seat check)"
  - "A worker view asking more draws the next page in a real browser, never a record its seat may not see, and the next push hands every page asked for (guest-sandbox --transport=more)"
  - "The skill and the guest README say the props and the ask; the hosted page's up-front bytes stay flat"
priority: "high"
tags:
  - "guest"
  - "larger-apps"
  - "hq:feature:f-guest-views-know-the-cut"
source: "Graview HQ feature:f-guest-views-know-the-cut; docs/larger-apps.md (PR #1040), section 7 item 8"
---
