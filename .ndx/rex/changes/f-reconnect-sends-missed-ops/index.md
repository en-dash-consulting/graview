---
id: "57bf17d2-f3ba-40fe-b555-63331f678c82"
type: "change"
title: "A page coming back is sent the ops it missed, not the whole state, unless a record really left its sight"
slug: "f-reconnect-sends-missed-ops"
intent: "From HQ feature:f-reconnect-sends-missed-ops. Since 0.3.2 every app with the built-in conversations with the AI (whose sights follow what they are about) sent a sighted seat the whole state on each reconnect, because the server could not tell whether a followed record left its sight while the page was away. Now a page says what its seat was judged under (`sight`, `sightKeyOf`, from its last welcome or state) and what it holds (`held`, `heldDigestOf`, with the long texts it holds back named in `back`) in its hello, since a cursor says which ops a page was sent and not what it holds; with them, the server checks the page holds exactly what the seat was served at its cursor, reads what the seat was served at the page's cursor from the app as it stood then (`pastOf`), folds the ops it would send on, and sends those ops when the result is exactly what the seat is served now, the whole state otherwise (a record left or joined its sight, the seat's sight key moved, the clock moves sight). A page that says no sight is judged as before. Built with part 3 of feature:f-page-keeps-its-copy, which answers an open on a kept copy with the same judgment. Code: packages/core/src/sight-key.ts, seat.ts; packages/ship/src/live-protocol.ts, live.ts, remote.ts."
acceptanceCriteria:
  - "A reconnect after a gap in which no record left the seat's sight is answered with the missed ops, and one in which a record did leave (a followed record closed, a record's own change) is answered with the whole state (ship unit tests, and a served test over a socket with an app that has the built-in conversations)"
  - "A seat that lost a role while away is answered with the whole state; a page that says no sight is answered as before (ship unit tests)"
  - "A page that polled past a record leaving its sight, or took a push and lost the whole state after it, or whose log was restored and grew again, is answered with the whole state (ship unit tests)"
  - "Nothing more is served than before: each narrowing case falls back to the whole state, and a delta folded onto what the page held equals the whole state (ship unit tests)"
priority: "medium"
source: "Graview HQ feature:f-reconnect-sends-missed-ops"
tags:
  - "ship"
  - "core"
  - "hq:feature:f-reconnect-sends-missed-ops"
---
