---
"@graview/core": patch
"@graview/ship": patch
---

A host that compacts with core alone is told which records a checkpoint changed, as ship's `compact()` told it: `store.changedBy(checkpoint)`, asked before the archive moves, and `store.compact(checkpoint).changed` after, each `{ upserted, removed }` against the checkpoint the log began at, so the old rows with those written are the new checkpoint. Links count by record: a link made, taken out or changed rewrites the row of each record at its ends. `checkpointChanges(before, after)` says the same of two snapshots, and a record read back from storage is said changed only where its row differs. Ship's `Compaction.changed` is core's now.

Compatibility: additive. `checkpointChanges`, `CheckpointChanges` and `Compacted` are new on `@graview/core`, `Store.changedBy` is new, and `Store.compact` returns a `Compacted`, a `LogArchive` with `changed`. Ship's `Compaction.changed` no longer names a record whose row is the same in both checkpoints.
