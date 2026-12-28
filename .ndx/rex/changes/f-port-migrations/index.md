---
id: "c5de6da3-b51e-45de-8dc2-1a744d54b484"
type: "change"
title: "A change to an app migrates records kept in a storage port, in steps"
slug: "f-port-migrations"
intent: "A host that keeps an app's records in a storage port changes the app's declaration with the same plan planMigration makes over the whole graph, planned, applied, indexed and undone a page at a time, resumable after any step, with reads held as not ready while the records are mixed."
acceptanceCriteria:
  - "PR 1 (done, #1167): planMigration is one loop over migrationPlanner's node, edge and finish; fed records and links in pieces of any size, the planner gives the whole plan's primitives and every other answer, and its shared values group as sharedValues does in any order (unit, a-migration-planned-record-by-record-is-the-one-planned-whole)"
  - "PR 2 (done, #1170): a migration job and its marker are kept in the port; planning stages each page's primitives and the accumulators, and the staged primitives and the preview equal the whole plan over 300 worlds in the memory port and 12 in a SQLite port, with tiny pages, a step retried after it throws, a step taken twice and the port opened again between steps (unit, a-migration-planned-in-pages-is-the-one-planned-whole)"
  - "PR 3: while a migration applies, every read raises PortNotReady and writes are held; each staged page commits as one op of one batch, and the flip writes the new shape (unit)"
  - "PR 4: the indexing phase rebuilds what the shape changed through the stepped rebuild, and every layout range of the finished port is byte-equal to a port built fresh from the folded graph (unit)"
  - "PR 5: a migration is undone as a job, refused where a record it wrote changed since, and gives back a port byte-equal to the one before (unit)"
  - "PR 6: Cloud runs the job from its room: propose_change plans the preview, apply_change applies it under held writes, an alarm steps it, and a read says the app is changing (Cloud)"
priority: "high"
tags:
  - "core"
  - "storage"
  - "migrations"
  - "hq:feature:f-port-migrations"
source: "Graview HQ feature:f-port-migrations"
---
