---
id: "bd1f4a23-ee83-4c42-b2e1-c25c2e79e921"
type: "change"
title: "A port's writes cost about what they did before it kept history"
slug: "f-port-writes-cost-what-they-did-before-history"
intent: "A large change through a storage port costs about what it did before every write also kept its history, with nothing it stores or answers changed."
acceptanceCriteria:
  - "The memory port answers every get and scan, forward and back, as the SQLite port does through thousands of puts, deletes and range deletes in batches large and small (unit)"
  - "Both ports pass the conformance suite, and history through the port still pages as the memory store serves each seat (unit)"
  - "The three seeding tests run near or under what they took before history was kept, within the hook limits they had before (unit)"
  - "A test shard is given thirty minutes again (ci.yml)"
priority: "high"
tags:
  - "core"
  - "storage"
  - "performance"
  - "hq:feature:f-port-writes-cost-what-they-did-before-history"
source: "Graview HQ feature:f-port-writes-cost-what-they-did-before-history"
---
