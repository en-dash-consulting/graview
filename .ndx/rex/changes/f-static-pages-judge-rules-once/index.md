---
id: "3e910540-96fc-46c9-abc4-af7f3d55f0ab"
type: "change"
title: "A static render judges the app's rules once, not once per record page"
slug: "f-static-pages-judge-rules-once"
intent: "From HQ feature:f-static-pages-judge-rules-once (Cloud's brief): exporting an HQ-shaped app (14 rules, computed fields, 2,107 records) took 34.4 s, 34.1 s of it drawing 1,000 record pages, because each record's page in renderSite asked the seat's store for every problem and the store judged every rule over every record again. A seat's view under a sight judges over its served graph, which the store's per-state judgment did not keep, and a rule that reads the clock was never kept. Keep a seat's view's judgment for each state of its served graph, as the store keeps its own, and judge once per render, handing each record's page the problems that name it as its seat may see them."
acceptanceCriteria:
  - "renderSite of many record pages judges each rule over each record once, with or without a rule that reads the clock: the judgments grow with the records, not pages × records (unit test, packages/pages)"
  - "renderPlace of one record's page judges once (unit test)"
  - "Each record's page shows the problems that name it and no other's, said once; a seat is shown only the problems of what it may see (unit test)"
  - "A seat's view judges once for each state however often it is asked, judges again once a record is written or its sight moves, and each seat keeps to its own problems (unit test, packages/core)"
priority: "medium"
tags:
  - "core"
  - "pages"
  - "hq:feature:f-static-pages-judge-rules-once"
source: "Graview HQ feature:f-static-pages-judge-rules-once"
---
