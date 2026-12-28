---
id: "b6d865ca-6d41-40b0-a4d1-83922781bf81"
type: "change"
title: "Whoever may change an app is told when its history is nearly full"
slug: "f-factory-agents-see-how-full"
intent: "The answer to a change tells the owner and editors how full the app's history is against the host's limit, from three quarters of it, in the same words on every host, and never tells anybody else."
acceptanceCriteria:
  - "historyWords (@graview/core/limits) says nothing at 0% and 74%, says the size, the limit and the percent at 75%, and says it is full at 100% and over; limitsUsage gives historyPercent, rounded down (unit)"
  - "limitsUsage counts the log as it grows, each op once, and counts it again after a compaction or a cut (unit)"
  - "graview serve puts historyFull on the answer to POST /graview/ops and the socket's ack for the owner and an editor from 75%, and never for a viewer, a visitor, a shared seat, a person on the link or a bounded seat (unit)"
  - "graview mcp adds the sentence after an act that landed, against a folder and a served store, for the owner and never for a viewer, a visitor or a shared seat, and for nobody below 75% (unit)"
priority: "high"
tags:
  - "core"
  - "ship"
  - "tools"
  - "limits"
  - "hq:feature:f-factory-agents-see-how-full"
source: "Graview HQ feature:f-factory-agents-see-how-full"
---
