---
id: "4cd663e8-5752-4f67-8ca5-c0bf53c8f813"
type: "change"
title: "A store names each change once, and an act stamps the day it is judged on"
slug: "f-counters-count-own-ids"
intent: "Security and reliability fixes: a store's next change is named once and as a server takes it, whatever the log it takes holds, and an act run on a port's working set stamps $today with its held day."
acceptanceCriteria:
  - "A store fed batches named with huge numbers, its own tag's included, mints distinct batches of the shape a server takes from a client (unit)"
  - "A store fed ids named with huge numbers mints distinct op ids, each an exact count, and one opened on its log names none of them again (unit)"
  - "An act through the port begun before midnight and stamped after it stamps the day it began on, in the app's zone or with none given; the next act stamps the new day (unit)"
priority: "high"
tags:
  - "hq:feature:f-counters-count-own-ids"
  - "core"
  - "store"
---
