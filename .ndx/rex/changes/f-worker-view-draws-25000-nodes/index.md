---
id: "5bbfc9a6-bfcb-47ec-b0b7-5dd53470fc26"
type: "change"
title: "A worker view may draw 25,000 nodes by default"
slug: "f-worker-view-draws-25000-nodes"
intent: "From HQ feature:f-worker-view-draws-25000-nodes (Nick's decision 2026-12-03, after a person's view hit the cap). A worker view's `maxNodes` was 5,000 by default, a round guard from FR-94 rather than a measurement, and every text node counts, so it stopped a list of about 1,500 rows. The page is held to time by `pushMs` and `drawMs`, which stay; raise the count to 25,000."
acceptanceCriteria:
  - "mountWorkerView, the open renderer and the headless run take 25,000 nodes when the host says no maxNodes (guest unit tests)"
  - "A view that draws 100,000 nodes is still stopped by the node cap, its plain face drawn (guest-sandbox --transport=limits)"
  - "The graview-worker-view skill says 25 000 nodes"
priority: "medium"
tags:
  - "guest"
  - "limits"
  - "hq:feature:f-worker-view-draws-25000-nodes"
source: "Graview HQ feature:f-worker-view-draws-25000-nodes"
---
