---
id: "677012d7-4394-4fe8-881c-5a5a93844f36"
type: "change"
title: "A port's history is built again in steps after a rollback began it again"
slug: "f-port-history-rebuilt-after-rollback"
intent: "Where a version that could not tell a port's history was whole (0.4.16 and older over a port 0.4.17 wrote), or a build that keeps no history, began the history again above rows the port still holds, a host can build it again in bounded, resumable steps down to where its log begins, and is told where it stops and why."
acceptanceCriteria:
  - "stepHistoryRebuild on @graview/core/storage/rebuild walks down from where the moments are whole, at most limit rows and wallMs a step, and moves history-from down only to a change every one above it kept moments for (unit, memory and SQLite ports)"
  - "Over a port this version wrote, then a build that kept no history, then this version again, the rebuild writes each such change's moments row for row as this version writes them, and each seat's history then pages on the moments from seq 0 as the memory store serves it, the fingerprint core's (unit, conformance)"
  - "A change committed between two steps, or while a step reads, refuses only that step's batch, and the steps go on to the same end (unit)"
  - "A trimmed log stops at where it begins with stopped.reason log-start; a change the log lacks stops above it with change-missing; a port already whole is answered done and written nothing (unit)"
  - "A port this version wrote that 0.4.15 then wrote to has its history whole again from 0, every change found kept and no row written again (unit, from the 0.4.15 fixture)"
  - "@graview/core/storage carries none of it (STORAGE_PARTS)"
priority: "high"
tags:
  - "core"
  - "storage"
  - "hq:feature:f-port-history-rebuilt-after-rollback"
source: "Graview HQ feature:f-port-history-rebuilt-after-rollback"
---
