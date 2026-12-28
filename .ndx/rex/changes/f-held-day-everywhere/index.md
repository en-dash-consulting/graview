---
id: "cc2cccaf-ebd6-4c55-8db2-70dc98a2c61d"
type: "change"
title: "One act reads one instant"
slug: "f-held-day-everywhere"
intent: "An act run on a port's working set stamps $now, works out now() and keeps a following kind's values at the instant its day was held, so an act across midnight never stamps two days."
acceptanceCriteria:
  - "Through the memory port and the SQLite port, an act begun before midnight and stamped after it stamps $today, $now and now() at the instant its day was held (unit)"
  - "A kind that follows the record the act changed works out today() and now() at that same instant (unit)"
  - "A plain store, which holds no day, reads the clock as before (unit)"
priority: "medium"
tags:
  - "core"
  - "storage"
  - "hq:feature:f-held-day-everywhere"
source: "Graview HQ feature:f-held-day-everywhere"
---
