---
"@graview/core": patch
---

A page asks for a record and its links through the same door as a list, `windowAskOf` (`@graview/core/storage`): `openRecord({ id, neighbors })` opens a record window over the new `PortStore.openRecordWindow`, and `catchUpRecord` opens it again after a reconnect against what the page held. A record window holds the record as the seat is served it and the first `neighbors` of each relation's links each way whose far end the seat sees, in link rank, each relation counted as the seat sees it, so a page can say "+n" without saying anything of links it may not see. A record the seat may not see is answered exactly as one that does not exist. The window is matched on every change: a record or neighbor that leaves the seat's sight leaves it, a link to a record the seat may not see tells it nothing, and a field naming a record the seat stops seeing is served again without it. Record windows count against the same window limits as list windows, and a new limit on `AppLimits`, `recordNeighbors` (24), holds how many of a relation's links one holds. A host's `heldKinds` reach record windows too. `PortStore` gains `recordPage`, `onRecordWindow` and `relations`, `closeWindow` closes record windows, and `openWindows` counts them.

Compatibility: additive. A host that writes a whole `AppLimits` object, rather than a tier, names `recordNeighbors` too.
