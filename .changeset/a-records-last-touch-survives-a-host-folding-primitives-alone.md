---
"@graview/core": patch
---

A record's last touch survives a host that refolds a checkpoint and its tail by applying each op's primitives alone. A store opened on such a graph and its log held a record made behind the checkpoint and changed after it at the time of its making: `updatedAt` and `updatedBy` went back to an earlier change while every field was right, because the fold stamps them and the primitives do not. Now a store opened on a graph and its log stamps each record that says it was last touched before an op of that log touched it, by that op, and `Graph.touchFrom` mends a graph whose stamps went back from the ops it was folded from, archived ones too. A touch is never taken back, and nothing a record does not hold is added.

Compatibility: no shape changes. A store opened on a snapshot and its log may say a later `updatedAt` and `updatedBy` than the snapshot held, where the log says the record was touched later; a host that folds by hand calls `graph.touch(op)` after each op's primitives, as `OperationLog.fold` does.
