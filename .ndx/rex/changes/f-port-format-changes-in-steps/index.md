---
id: "d4916f84-2ac4-44ec-8208-8f05f0aa3725"
type: "change"
title: "A port in the format before this version's opens and builds its index in steps"
slug: "f-port-format-changes-in-steps"
intent: "A bump of a kept index's format strands no port: a port written in the format right before opens and is served while what the new format adds is built in steps a host takes between requests, and reads stay right while an index is rebuilt."
acceptanceCriteria:
  - "Every kept index past its first format declares how the format right before it is read (FORMAT_PATHS), and none from any other; a bump without one fails a test (unit)"
  - "A port keeping K or C in format 1, F in format 2, E in format 3 or N in format 1 opens and is served as it was, through the memory and SQLite ports (unit)"
  - "K, C, F and E are built in steps by stepIndexRebuild, each step from a store opened afresh with acts between them, into exactly what a port kept in this version's formats all along holds, through the memory and SQLite ports (unit)"
  - "Before the first step, after every step and once whole, a seat that sees some records is served the list and count the memory store serves it, and a name held within its sight is refused exactly where memory refuses it (unit)"
  - "A step reads at most its row bound (1,000 by default) and stops at its time (1 s by default); holdIndexesBuilt throws PortNotReady with phase, done, of and retryAfter while an index is built (unit)"
  - "A port two formats behind is refused: built again from the log (unit)"
priority: "high"
tags:
  - "core"
  - "storage"
  - "hq:feature:f-port-format-changes-in-steps"
source: "Graview HQ feature:f-port-format-changes-in-steps"
---
