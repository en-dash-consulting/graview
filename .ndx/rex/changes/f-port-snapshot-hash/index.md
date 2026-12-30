---
id: "51f94b32-5a5f-4d18-b137-c0e01ee102e8"
type: "change"
title: "A storage port snapshot hash"
slug: "f-port-snapshot-hash"
intent: "A host takes the fingerprint of the graph a storage port holds in bounded steps, the same as core's snapshotHash of that graph, so a replay into a scratch port and the app it came from compare by one string."
acceptanceCriteria:
  - "snapshotHashOf over the memory and SQLite ports is core's snapshotHash of the same graph, in steps of 1, 2, 3 and 1,000 entries, ids whose UTF-8 order and JavaScript's order part included (unit)"
  - "Two ports built from one log in groups of different sizes hash the same, and another once a record differs (unit)"
  - "A step refuses to go on once the app changed since the hash began (unit)"
  - "A port written before it kept the hash's order builds it in steps (stepSnapshotOrder), then hashes as core does (unit)"
  - "The conformance suite takes the fingerprint through the port as core's snapshotHash, and another once a record differs (conformance)"
priority: "medium"
tags:
  - "core"
  - "storage"
  - "hq:feature:f-port-snapshot-hash"
source: "Graview HQ feature:f-port-snapshot-hash"
---
