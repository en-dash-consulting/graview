---
id: "a0c7b382-6b0a-4014-b517-9f2b718baa18"
type: "change"
title: "A port app is held to its limits as the memory store holds it"
slug: "f-port-holds-app-limits"
intent: "A host hands openPortStore an app's limits, and the port refuses a change over them whole with a LimitError, judged from totals it keeps, as the in-memory store refuses it."
acceptanceCriteria:
  - "What a port app holds against its limits is said from the port's totals as the memory store says it, through adds, notes, links and removals (unit)"
  - "An act that would take a port app past its records, or its records and links past their bytes, is refused whole in the memory store's words; one that takes it no further past a limit is kept (unit)"
  - "An op over perOp's changes or bytes is refused through the port as in memory (unit)"
  - "In a group only the act over a limit is refused, and nothing of it is kept; an undo is held to the limits too (unit)"
  - "A port written with N in format 1 opens and acts as before, and is refused limits until it is built again from its log (unit)"
priority: "high"
tags:
  - "core"
  - "storage"
  - "limits"
  - "hq:feature:f-port-holds-app-limits"
source: "Graview HQ feature:f-port-holds-app-limits"
---
