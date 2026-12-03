---
id: "f9cf1a3e-add1-4296-8bb9-3a7f7eaf8133"
type: "change"
title: "Each signed-out visitor's requests in Talk are kept as their own"
slug: "f-talk-visitor-asker-per-visitor"
intent: "From HQ feature:f-talk-visitor-asker-per-visitor (Cloud brief b-cloud-2026-12-02-talk-needs, item 2). Security and reliability fixes for Talk's requests from signed-out visitors: record each request under the visitor who made it (the host's visitorKey) rather than the shared seat. Details are in the private HQ brief."
acceptanceCriteria:
  - "A request a signed-out visitor files is recorded under that visitor's own key (unit test)"
  - "Each signed-out visitor is shown their own requests and replies, and owners are shown every request (unit test)"
  - "A host that passes no visitorKey gets the documented behavior, named in docs/stability.md with a Compatibility line"
priority: "high"
tags:
  - "core"
  - "talk"
  - "rooms"
  - "privacy"
  - "hq:feature:f-talk-visitor-asker-per-visitor"
source: "Graview HQ feature:f-talk-visitor-asker-per-visitor"
---
