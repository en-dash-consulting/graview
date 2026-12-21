---
"@graview/core": patch
"@graview/hub": patch
"@graview/graverse": patch
"@graview/pages": patch
---

A count says how many records of a kind a seat sees, whether that is exact, and as of which seq. `countSeen(store, seat, { kind, where?, linkedTo? })` answers `{ count, exact, asOf }`, led by the seat's sight: a kind it sees whole is counted from the kind's own count without reading a record, a `via` sight from the links of the seat's own record, and any other sight from the kind with each record judged as the seat is served it. A filter is held to the record as the seat sees it, so a field kept from the seat matches nothing, and a count around a record the seat may not see is 0. Every count reads at most `COUNT_BUDGET` records (100,000) at every size; one cut there answers what it counted with `exact: false`, which `seenCountSaid` and `countedSeen` say as "at least 2,000" and "at least 2,000 tasks". `readSeen` answers the same with the first records it read.

The hub's facts count each kind through it, and name the kinds whose count was cut in `atLeast` (a cloud's kinds say `atLeast: true`); the Graverse says such a count, and every total it is part of, as "at least n". The routed face's district names on the city, its boards, the Connections page and "See all" count through it too, and say "at least" where a count was cut.

Compatibility: additive. `AppFacts.atLeast`, a cloud kind's `atLeast` and `KindMap`'s `exact` are new and optional to read; every count is the number it was below the budget. The ops, stored formats, the wire and the declaration are unchanged; `describePlace` answers as before.
