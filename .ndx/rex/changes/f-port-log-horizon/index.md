---
id: "b6b4c459-b048-443d-a568-8e5fc9accda9"
type: "change"
title: "A host trims its port's log below a horizon once its archive holds it"
slug: "f-port-log-horizon"
intent: "A host that archives each op of the log elsewhere drops the ops before a horizon from its storage port, in bounded steps, and the port answers below it as a compacted memory store does, so the log stops growing toward the host's size limit."
acceptanceCriteria:
  - "trimLog drops the ops before the lowest of the seq asked, the archive's, each pin and core's undo horizon, never inside a gesture, and says what held it (unit, memory and SQLite ports)"
  - "logPage and store.horizon say where the log begins, which is where a memory store compacted at the same seq begins (unit)"
  - "An undo of a batch behind the horizon is refused in the words a compacted store uses; one after it is taken back as on an untrimmed port (unit)"
  - "A suggestion, a decline and a link a person broke behind the horizon judge the app's own actor and an agent as on an untrimmed port: every op S names is kept in place, pinned under Sp (unit)"
  - "Each seat, restricted ones included, is served the same lists, counts, records and makers after a trim as before (unit)"
  - "A catch-up from behind the horizon serves every record it held as changed (unit)"
  - "The trim deletes in steps of at most step ops, each its own batch, stops at its wall-time budget, and goes on after a failure to the same port a single call leaves (unit)"
  - "A port written in S's format 1 opens, and its first trim pins what S names, in steps, before it deletes (unit)"
priority: "high"
tags:
  - "core"
  - "storage"
  - "hq:feature:f-port-log-horizon"
source: "Graview HQ feature:f-port-log-horizon"
---
