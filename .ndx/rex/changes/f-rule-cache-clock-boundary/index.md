---
id: "309a9e23-0d37-4bc4-8cf4-9ac64f5a0a41"
type: "change"
title: "A write through the port across a quarter hour reads only its working set"
slug: "f-rule-cache-clock-boundary"
intent: "A store's kept judgment of its rules is kept for the day each rule reads today() on, not the quarter hour, so a port write that crosses one is not judged whole and refused, and a rule that reads today() still sees the new day."
acceptanceCriteria:
  - "An act through the port begun a millisecond before a quarter hour and finished past it is made, reading no more of the port than one inside a quarter hour (unit)"
  - "An act through the port that crosses the day's turn is made on its working set, judged on the day it began, with or without a zone of its own (unit)"
  - "A store's kept judgment is kept across a quarter hour within the day, and a rule that reads today() is judged again once the day turns (unit)"
  - "A document rule's own zone turns its day where the store is given no zone (unit)"
priority: "high"
tags:
  - "core"
  - "storage"
  - "rules"
  - "hq:feature:f-rule-cache-clock-boundary"
source: "Graview HQ feature:f-rule-cache-clock-boundary"
---
