---
"@graview/core": patch
"@graview/ship": patch
---

Folds and checkpoints cost what they touch, not the whole graph. A list of primitives used to take a snapshot of the whole graph before and after it, for the way back and for the diff, so folding an op over 20,000 records took about 500 µs where over 200 it took about 10, and every fold, `store.verify()`, a reader's past and every live act paid it. Now the graph keeps what the list wrote: a refused list puts back exactly those records and links, with their order, each kind's count, the archived and the seats, and the diff is worked out from the same, saying what it said before — but for a link taken out by its own id where the primitive named other ends, which is now said with the ends it had. A link put back in place by a rollback is listed at each of its records where it stood, too.

`store.checkpoint()` folds the tail once. It verified the store by folding from the last epoch, then folded again to the checkpoint's seq, and once more for each published seq behind it; now one fold from the horizon stops at each of those seqs and runs on to the head, where it is compared with the graph held, undos put back as the store put them back, and the log is folded again by `verify()` where the two part or a write an older declaration accepted, held as written, was folded, so such a store is still refused in its words. A store compacted at a checkpoint it made, with nothing written since, does not fold past the seqs it is asked for the next time, so a host compacting in steps folds each op once. On 20,000 records and 11,000 ops a checkpoint went from about 11 s to under half a second. `OperationLog.foldThrough(schema, stops, { to })` is the one fold, and `checkpointAt` is it with one stop. What a checkpoint holds is unchanged.

`opened.compact()` says which records it changed: `Compaction.changed` names those the new checkpoint holds otherwise than the one before it (`upserted`, made, written, linked or unlinked between the two horizons) and those it no longer holds (`removed`), so a host that keeps a checkpoint as a row a record rewrites only those rows.

Compatibility: additive. `Compaction` gains `changed`, and `OperationLog` gains `foldThrough`; a checkpoint and a verify say what they said before, and a diff does but for the link above. Nothing a host holds breaks.
