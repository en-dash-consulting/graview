---
"@graview/core": patch
---

A sighted seat's served log grows at the cost of the change, not of the app. Where a sight can move without its record being touched (a record that follows another, one reached from another, one held in a membership), serving a seat the log after a change read every id the log was ever judged by to find the records to judge again, so a change and its serving cost 0.77 ms at 20,000 ops and 5.2 ms at 100,000 on Graview Cloud, against 0.07 and 0.24 ms for the change alone, paid by every sighted seat on every change. The ids judged are now kept by the kind each is, so a change reads only the ids of the kinds it can move, and none where nothing moves without a touch. Each seat is judged as before.

Compatibility: no shape changes.
