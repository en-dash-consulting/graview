---
id: "fb9bbf8f-d92a-4f3b-919b-2bc64573b12f"
type: "change"
title: "A small write through the port keeps two fewer history rows"
slug: "f-port-small-writes-keep-fewer-history-rows"
intent: "A small change through a storage port writes no mark of where its history is whole, so a relabel on SQLite costs about half as much more than it did before the port kept history, with every history and fingerprint answer unchanged."
acceptanceCriteria:
  - "A relabel through the port writes neither the history-at nor the z-at mark, and a store reads neither for a change after its own (unit, conformance)"
  - "Each seat's history pages, where the moments begin and the fingerprint are the same right after a trim, after the change that follows it, and once the history is forgotten up to the head (unit, conformance)"
  - "A port 0.4.15 wrote, trimmed or not, opens and pages each seat's history as the memory store serves it, its fingerprint whole, before and after this version writes (unit, from ports 0.4.15 wrote)"
  - "A port this version wrote and 0.4.15 then wrote to opens with its history whole from 0.4.15's first change; what 0.4.15 reads of it is said in the changeset (unit)"
  - "A relabel through the SQLite port costs about half as much more than it did at 4fa1de38a as on main: measured 1.07 to 1.12 times, against 1.18 to 1.22 on main"
priority: "high"
tags:
  - "core"
  - "storage"
  - "performance"
  - "hq:feature:f-port-small-writes-keep-fewer-history-rows"
source: "Graview HQ feature:f-port-small-writes-keep-fewer-history-rows"
---
