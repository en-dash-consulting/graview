---
id: "c5de6da3-b51e-45de-8dc2-1a744d54b484"
type: "change"
title: "A change to an app migrates records kept in a storage port, in steps"
slug: "f-port-migrations"
intent: "A host that keeps an app's records in a storage port changes the app's declaration with the same plan planMigration makes over the whole graph, planned, applied, indexed and undone a page at a time, resumable after any step, with reads held as not ready while the records are mixed."
acceptanceCriteria:
  - "PR 1 (done, #1167): planMigration is one loop over migrationPlanner's node, edge and finish; fed records and links in pieces of any size, the planner gives the whole plan's primitives and every other answer, and its shared values group as sharedValues does in any order (unit, a-migration-planned-record-by-record-is-the-one-planned-whole)"
  - "PR 2 (done, #1170): a migration job and its marker are kept in the port; planning stages each page's primitives and the accumulators, and the staged primitives and the preview equal the whole plan over 300 worlds in the memory port and 12 in a SQLite port, with tiny pages, a step retried after it throws, a step taken twice and the port opened again between steps (unit, a-migration-planned-in-pages-is-the-one-planned-whole)"
  - "PR 3 (done, #1174): acknowledged, a change is planned again under held writes and stops with writes open where it says otherwise than its preview; while it applies every read and write of a store over the port raises PortNotReady (numbers to owners alone); each staged page commits as ops within perOp of batch migration:v<version>, whose primitives equal planMigration's and fold to its graph over 200 worlds in the memory port and 12 in a SQLite port, with a step retried after or before its batch, taken twice and the port opened again between steps leaving the same bytes; the flip writes the new shape and the host's meta in one batch or neither (unit, a-migration-applied-in-pages-is-the-one-planned-whole)"
  - "PR 4 (done, #1176): the indexing phase builds what the shape changed through the stepped rebuild toward portShapeOf(afterApp), from every record and link, a batch of about a thousand rows a step; after the flip every LAYOUT_PREFIXES range is byte-equal to a port built fresh under afterApp from the same ops (only meta migrated and migration-replans left out), over 200 worlds in the memory port, 12 in a SQLite port and ten named shape changes in both, with every read from the acknowledgment to the flip refused or the one before the change, and every read after it, a unique value's judgment among them, the fresh port's (unit, a-migration-applied-in-pages-is-the-one-planned-whole)"
  - "PR 5 (done, #1177): a migration is undone as a job with writes held, refused before it writes anything live where any record changed since (saying how many), its ops are behind the log's horizon or the apps are not the ones it was made between; each op of the change is committed back under undoes, what it took out listed again in the order it was, and the port after the flip is byte-equal to one built fresh under beforeApp from the same ops and its graph the graph before the change, over 200 worlds in the memory port and 12 in a SQLite port, with a step retried after or before its batch, taken twice and the port opened again between steps (unit, a-migration-undone-in-pages-gives-back-the-app-before-it)"
  - "PR 6: Cloud runs the job from its room: propose_change plans the preview, apply_change applies it under held writes, an alarm steps it, and a read says the app is changing (Cloud)"
priority: "high"
tags:
  - "core"
  - "storage"
  - "migrations"
  - "hq:feature:f-port-migrations"
source: "Graview HQ feature:f-port-migrations"
---
