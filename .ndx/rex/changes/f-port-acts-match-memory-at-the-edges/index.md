---
id: "8da55e26-0791-4003-b967-c4590989169a"
type: "change"
title: "An act through the port is answered as in memory at the edges"
slug: "f-port-acts-match-memory-at-the-edges"
intent: "Security and reliability fixes: four edges where an act through a storage port was answered otherwise than in memory, each now answered alike."
acceptanceCriteria:
  - "A link given an id another link holds far from the act is refused through the port in the memory store's words, and one taken out by its own id alone is taken out as in memory (unit)"
  - "A port whose links were kept in E's format 3 still opens and acts (unit)"
  - "A seat acts on a record holding its own words as in memory, after an undo puts them back and after an undo brings the record back, and alike whether the words name a record it may not see or nobody's (unit, conformance)"
  - "A record seen seventy links down a chain of follows is acted on as in memory, and one the seat may not see there is refused as an id nobody holds (unit, conformance)"
  - "Past all an act reads on, a record seen and one the seat may not see are refused in the words of an id nobody holds (unit)"
  - "An act or an undo that reads more than actBytes, which memory runs, is refused in words that name the limit and actBytes, and is run once the host raises it (unit)"
  - "Every test of #1129 still holds (unit)"
priority: "high"
tags:
  - "core"
  - "storage"
  - "hq:feature:f-port-acts-match-memory-at-the-edges"
source: "Graview HQ feature:f-port-acts-match-memory-at-the-edges"
---
