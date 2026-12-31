---
"@graview/core": patch
---

A migration that starts a port's history afresh tells its host, as a change through the port does. A migration's steps write their ops without a port store, so where the first of them found the history the port keeps not whole at the head (as a rollback across a declaration change leaves it) the history began again with nothing said. Now the step says it once, through `onHistoryReset` among the hooks a host hands each step, with where the history began before and where it begins now; without it the step warns once, as the port store does, and a callback that throws stops no step. A migration over a whole history says nothing, applied or taken back.

Compatibility: new optional `PortMigrationHooks.onHistoryReset`, called with `{ fromSeq, toSeq, reason }` (`HistoryReset`); a host that leaves it unset sees a `console.warn` where a migration begins a port's history afresh, and needs no other change.
