---
id: "e8731f7b-2afa-4ac3-98b8-693e4c199c3e"
type: "change"
title: "A hub search answers in each app over what the seat is served, inside its budget, and keeps kind: for apps with no shape yet"
slug: "f-find-everywhere-in-app-sound"
intent: "From HQ feature:f-find-everywhere-in-app-sound, found while Cloud built find_everywhere on @graview/hub 0.2.42. Three things in the hub's in-app find: (1) answerInApp's find reads the store exactly as the seat is served it (seenBy), as a room's own search does, so every host gets the same answer the seat's page would; (2) the question budget ({ ms, records }) holds inside the work, not only before it, and the answer says what was cut; (3) for an app whose shape is not kept yet, a kind: condition is kept and judged in the app, so `aster kind:vendor` returns only vendors and `kind:vendor` alone returns them."
acceptanceCriteria:
  - "An in-app find for a seat returns only hits, labels and counts that seat is served (unit test in @graview/hub)"
  - "A search over a kind larger than the records budget stops at the budget and the answer says it was cut; the time budget is checked during the work (unit test)"
  - "kind: on an app with no kept shape narrows to that kind, alone and with words (unit test)"
priority: "high"
tags:
  - "hub"
  - "hq:feature:f-find-everywhere-in-app-sound"
source: "Graview HQ feature:f-find-everywhere-in-app-sound"
---
