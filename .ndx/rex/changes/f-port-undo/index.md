---
id: "a5093cc3-8ab4-4909-af67-216a30d5adc0"
type: "change"
title: "Undo on the storage port"
slug: "f-port-undo"
intent: "A host takes a change back through an app served by its storage port as the memory store takes it back: the same batches, judged the same way, reaching back to core's own undo horizon and saying it the same way."
acceptanceCriteria:
  - "PortStore.undo takes back a seat's own change in the same ops as the memory store (unit)"
  - "A member taking back another's change, a seat whose role may not make it, and a change made before the seat's role was reduced are answered as the memory store answers them (unit)"
  - "A batch touching a record the seat can no longer see is refused in the memory store's words, saying nothing of what changed (unit)"
  - "A batch behind core's undo horizon is refused as a compacted memory store refuses it, and one within it is taken back alike (unit)"
priority: "high"
tags:
  - "core"
  - "storage"
  - "hq:feature:f-port-undo"
source: "Graview HQ feature:f-port-undo"
---
