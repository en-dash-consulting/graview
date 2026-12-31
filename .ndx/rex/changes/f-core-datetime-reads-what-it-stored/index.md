---
id: "9929f9af-c5a8-416c-af0e-99d95917ab36"
type: "change"
title: "A stored datetime that an earlier version accepted still loads"
slug: "f-core-datetime-reads-what-it-stored"
intent: "Cloud's production canary of 0.4.12 failed restoring HQ: a datetime field's strict check (from 0.4.11) refused values Date.parse had accepted and an earlier version stored, so a restore or replay refused the whole app. Keep new writes strict; load what was stored."
acceptanceCriteria:
  - "A value a datetime field took before 0.4.11 and refuses now is kept as stored and read as no date by rules, computed values and a list's sort, filter and groups."
  - "validateGraph reports it as moment-from-before, not node-shape."
  - "Restore and replay hold to an equal snapshotHash with the value in the snapshot, the checkpoint's base and the log."
  - "A write to another field of the record is accepted; a write that sets the field is held to the strict check."
tags:
  - "hq:feature:f-core-datetime-reads-what-it-stored"
---
