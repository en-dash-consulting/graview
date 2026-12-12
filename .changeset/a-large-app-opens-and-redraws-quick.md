---
"@graview/core": patch
"@graview/guest": patch
---

A large app moves between its pages and redraws a change from somebody else more quickly. Every record's computed values were worked out again, and every record was copied and labeled again, each time a worker view was handed what it reads, a list sorted by a computed field, or a row drew, whatever had changed. Now `computedValues` keeps what each record's values were worked out from (the record itself, and each relation walked and kind swept, with the records each answered) and works them out again only once one of those answers differs; a kind swept by many records is swept once for each state of the graph, not once for each record. A computed value that reads the time of day (`now()`), the person a seat is said as, or another app's records is worked out fresh every time, as before, and a seat's own reading is worked out again whenever the store moves. A worker view's plain copy of a record, and its label, are kept until the record is written or the day, the locale or the zone changes. A status board asks which acts reach which column once, not once for each card.

Measured on a copy of a ~2,000-record app with its own two worker views: moving to its home went from 146 ms to 80 ms at a desk and from 479 ms to 233 ms on a phone (CPU slowed four times); a lease renewed elsewhere cost the open home a 79 ms long task at a desk before and 11 ms after, and 420 ms on a phone before and 266 ms after; and its open list view 67 ms at a desk before and none after.

Compatibility: additive, with one narrowing. `computedValues` answers as it did, and each call gets its own `values` and `refused`; a set or a record inside a value, and a list or a record inside a worker view's plain copy of a record, may be handed to other callers too, and is frozen, so code that changed one in place now throws. A seat's graph (`store.seenBy(…).graph`) says its `revision` as a string that moves with the store as well as the graph.
