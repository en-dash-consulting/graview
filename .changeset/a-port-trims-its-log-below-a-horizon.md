---
"@graview/core": patch
---

A host trims its storage port's log below a horizon once its own archive holds the ops before it: `store.trimLog({ below, archived, pins, step, budgetMs })` deletes them in steps of at most 1,000 ops, each one batch, starts no step after five seconds, and goes on from where the log begins, kept in the port's meta, when asked again. It never goes past the archive, a pin, core's undo horizon or into a gesture, and says what held it. The log then begins there as a compacted store's does: `store.horizon` and each `logPage` say where, a page asked from before it answers from it, an undo behind it is refused in the horizon's words, and a catch-up from before it serves every record it held as changed. What a seat is served is unchanged, and every op a suggestion, a vote or a decline is read by stays in place, so what people declined still holds.

Compatibility: additive on `@graview/core/storage`: `PortStore.trimLog`, `PortStore.horizon`, `Page.horizon` on a log page, and the `LogTrimAsk`, `LogTrimmed` and `LogHeldBy` types. S's key layout is format 2, keeping the seqs it names under `Sp`: a port written by this version, or trimmed by it, is refused by an earlier one; a port in S's format 1 opens as before and is pinned by its first trim. `limitsUsage().tailOps` counts the log from its horizon.
