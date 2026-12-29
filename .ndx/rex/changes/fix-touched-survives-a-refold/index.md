---
id: "2b0783f6-856d-4e60-96a6-17300f0142c2"
type: "change"
title: "A record's last touch survives a host folding primitives alone"
slug: "fix-touched-survives-a-refold"
intent: "A store opened on a graph a host refolded from a checkpoint and its tail with applyPrimitives alone says each record's last touch as its log does, and a graph whose stamps went back is mended from the ops it was folded from."
acceptanceCriteria:
  - "Core's own refold from a checkpoint and its tail stamps an edit-<kind> as it was stamped when it landed (unit)"
  - "A store opened on a graph folded from primitives alone and its tail says each record's four as the store that made them did (unit)"
  - "Graph.touchFrom over the archived ops and the tail mends a graph whose stamps went back behind the horizon (unit)"
  - "An op served withheld, a migration and a removal that left the record out mend nothing (unit)"
  - "A touch is never taken back, who is not said where a record holds none, and an op that stamps nothing mends nothing (unit)"
  - "The store and archive claims failed when run against the code before this change (unit)"
priority: "critical"
tags:
  - "core"
  - "touched"
  - "checkpoint"
source: "Production report from Graview HQ on Cloud at 0.4.2"
---
