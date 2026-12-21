---
id: "69a67443-8283-4689-8c98-c3996c02bca1"
type: "change"
title: "Larger apps, phase 1: folds and checkpoints cost what they touch"
slug: "f-large-apps-framework-phase-1"
intent: "On 20,000 records and 11,000 ops a checkpoint took 10.6 s, a fold 438 µs an op (9 at 50 records) and a stepped compaction of 50 ops 440 ms: each primitive list took a snapshot of the whole graph before and after it, and a checkpoint folded its tail at least twice, once more for each published seq behind it. Make the way back and the diff of a primitive list what it wrote, fold a checkpoint's tail once with the verify as a compare at the head, and let a host compacting in steps rewrite only the checkpoint rows that changed (Compaction.changed). Previews copying the graph, invariants judging every record and ship's whole-graph save are later phases."
acceptanceCriteria:
  - "A fold takes no snapshot of the graph per op, and its cost per op over 20,000 records is within three times its cost over 200 (a-fold-costs-what-its-ops-touch)"
  - "A refused primitive list leaves records, order, counts, archived, seats and links as they were, on random lists put back in place too (a-refused-primitive-list-leaves-the-graph-as-it-was)"
  - "applyPrimitives says the same diff as the snapshot comparison it replaced, on random lists (apply-primitives-says-the-same-diff)"
  - "A checkpoint is the epoch the build before made, over histories with publishes, removals, writers, declines and far changes, compacted at once and in steps (a-checkpoint-is-the-epoch-it-was)"
  - "A checkpoint folds the tail once; 11,000 ops over 20,000 records make one inside a second; twenty steps fold each op once, inside a second; a write since or a drifted graph is verified again (a-large-app-compacts-in-what-its-tail-costs)"
  - "opened.compact() names the records the new checkpoint holds otherwise than the old (Compaction.changed), and the old rows with those rewritten are the new checkpoint (a-compaction-names-the-records-it-changed)"
priority: "high"
tags:
  - "core"
  - "ship"
  - "performance"
  - "hq:feature:f-large-apps-framework"
source: "Graview HQ feature:f-large-apps-framework, measured on 0.3.7"
---
