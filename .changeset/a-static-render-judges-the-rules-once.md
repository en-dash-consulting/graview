---
"@graview/core": patch
"@graview/pages": patch
---

A static render of a large app judges its rules once, not once for each record's page. `renderSite` asked the seat's store for every problem on each record's page, and a seat's view under a sight judged every rule over every record each time it was asked, since it judges over the graph its seat is served rather than the store's own; a rule that reads the time of day was judged afresh on every page even without a sight. An export of a large app spent nearly all its time there: Cloud measured 34 ms a page and 34 s for a thousand record pages. Now a seat's view keeps what its rules judged for each state, as the store does over its own graph, and judges again once a record is written or what the seat may see moves; and a render judges once for all its pages, each record's page shown the problems that name it, as its seat may see them. Measured on a generated app of 2,107 records and fourteen rules, rendered as one seat under a sight, the whole file of 2,112 pages went from 28 s to 0.33 s (13 ms a page to 0.16 ms), and from 33 s to 0.32 s where half its rules read the clock.

Compatibility: additive. `store.seenBy(seat).violations()` answers as it did; it is judged once for each state rather than on every call. `renderSite` and `renderPlace` write the same pages.
