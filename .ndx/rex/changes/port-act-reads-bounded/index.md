---
id: "4348ada9-0c49-4d43-a59d-06b788b087e7"
type: "change"
title: "An act through the port reads each record once, within its bytes"
slug: "port-act-reads-bounded"
intent: "Security and reliability fixes: what one act reads through a port is read once for all its runs and held to a number of bytes the host sets."
acceptanceCriteria:
  - "An act many links down a chain reads each record once over all its runs, not once a run (unit)"
  - "Past the most runs one act takes, a record many links down is answered in the words of an id nobody holds (unit)"
  - "An act under a busy record reads none of the busy record's links it never walks, and is answered as in memory (unit)"
  - "An act is answered alike whatever its other arguments name (unit)"
  - "A link between two records each linked to many others is taken out through the port as in memory, and one onto a record linked to more than an act may read is made as in memory (unit)"
  - "What an act may read is counted alike whatever its other arguments name (unit)"
  - "Past its bytes, a record the seat may not see is refused as an id nobody holds, and nothing changes (unit)"
priority: "high"
tags:
  - "core"
  - "storage"
source: "Graview HQ"
---
