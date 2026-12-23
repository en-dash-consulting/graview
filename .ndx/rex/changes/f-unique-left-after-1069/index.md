---
id: "c8e2ac39-b12a-414c-91c1-ed09b10fcef3"
type: "change"
title: "What #1069 left of unique: one lookup in memory, the studio carries it, a migration says every group it makes, F built again alone"
slug: "f-unique-left-after-1069"
intent: "From HQ feature:f-unique-left-after-1069, what f-unique-held-by-the-field-index (#1069) left: the studio's meta-schema did not carry `unique` (nor `cites`), so a declaration edited in the studio dropped it; the memory store read a kind whole for each act that wrote a `unique` value; a migration that retyped an already-unique field, or brought records back, did not say the groups it made; and a port whose `unique` fields changed was built again from the log."
acceptanceCriteria:
  - "`@graview/studio` opens, edits and writes back a field's `unique` (by name or `asWritten`) and `cites`, in a TypeScript declaration and a document, unchanged when left alone"
  - "The memory store judges a `unique` value with one lookup in a kept map from compare key to holders, kept on every write path (act, undo, host primitives, splice, archive and bring back, re-kind, a refused change put back), and refuses and allows exactly what it did: the oracle holds, with rows for undo, archive and bring back and re-kind against the map"
  - "`planMigration` says, in its words and `MigrationPlan.shared`, the groups a change makes in a field already unique (a retype that converts values to one, records brought back), and not a group that stood before"
  - "A port whose declaration changes only the fields F keeps has F built again alone (`rebuildFieldIndex`), holding what a port written under that declaration holds; a declaration that changes more is refused and nothing is written"
priority: "high"
tags:
  - "core"
  - "studio"
  - "storage"
  - "larger-apps"
  - "hq:feature:f-unique-left-after-1069"
source: "Graview HQ feature:f-unique-left-after-1069"
---

# The plan

1. **The studio carries `unique` and `cites`**: the field node, a
   `set-unique` and a `set-cites` act, the reading of a TypeScript
   declaration and a document, the declaration and the source written back,
   and the document edits.
2. **Who holds each value, kept**: the graph keeps, per kind and field held
   unique, a map from the compare key (`uniqueKeyOf`) to the live records
   that hold it, built the first time it is asked and kept as records are
   written and put back; `holdUnique` looks a value up there.
3. **A migration's new groups**: the groups that stood before the change,
   under the declaration before, are read and carried to the fields they
   continue as; a group after the change that two records did not share
   before is said.
4. **F alone**, if cheap and sound.

# The plan as built

1. As planned, by a fork in the same worktree. A retype in `editDocument`
   (`retype-field`) now drops `unique` where the new type cannot hold one,
   as it drops `repeats`, and says so; before, it left a document the
   checker refuses.
2. The map lives in `Graph` (`uniqueHolders`), beside the seats it keeps
   the same way. It is kept where a record is written (`writeNode`, a patch,
   a spliced text, a removal, a stamp) and where a change is put back
   (`rollBack`, before the nodes are restored; `restore` drops it whole, to
   be built again when next asked). A kind whose records the host keeps
   is read as `nodesOfKind` reads it, each time, inside `uniqueHolders`:
   the host's records change without the graph being written. The store
   no longer reads a kind for `unique` at all, so `Graph.unnoticed` went,
   and core's census falls from 264 to 263. The rows for undo,
   archive and bring back, re-kind, host primitives, a spliced text and a
   refused change put back each compare a store that keeps the map with
   one that reads the kind, and after every step the map with the kind read
   whole; taking the map's upkeep out of `rollBack`, the patch or the
   removal fails rows.
   Act p95, memory store, one `unique` name field, 300 acts after 20 warm:
   10,000 records 5.81 ms before, 0.14 to 0.34 ms after; 100,000 records
   80.7 ms before, 0.23 to 0.71 ms after. The first act that writes a unique
   value builds the map: 24 ms at 10,000, 267 ms at 100,000.
3. As planned. No change can merge two kinds into one today (each kind
   after continues at most one kind before), so the rule that reports any
   group two records did not share before covers that case should one be
   added; a retype and records brought back are tested.
4. Built: `rebuildFieldIndex` in `@graview/core/storage`. Where the
   declaration's shape as kept differs from this one's only in what it says
   of F (or F is in an earlier format), it deletes each field F kept or
   keeps now, with its counts, and writes them again from the live records
   of each kind it keeps a field of, read a page at a time through the
   kind's seam (`scanKind`), with F's format and the shape, in one batch
   held to the head it read. Building the port from the log reads the log
   and writes every index.

The cold review (no blocker) found: a kind the host keeps was read once
per value asked rather than once per check (now read once per graph
revision); `rebuildFieldIndex` rebuilt every kind with a field in F (now
only the kinds whose fields changed, or all where F's format is older), took
a kind named "F" for F's part of the shape, answered "nothing to do" for a
port that keeps no shape, and would rewrite a newer F format (now refused);
and the studio said a `set-cites` that only followed a renamed or removed
field, which `editDocument` follows itself (now not said). It holds every
entry it writes in one batch: building F for a kind of a million records
holds a million keys, said in its comment.

Left: the studio follows a relation's rename into `cites` on the document
path but not in its graph or its TypeScript; a `cites` change on a kind
that already exists is listed for the checkout, not written. Dropping the
ids recorded as colliding is still left from #1069.
