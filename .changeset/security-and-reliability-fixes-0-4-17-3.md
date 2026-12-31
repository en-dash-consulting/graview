---
"@graview/core": patch
"@graview/ship": patch
---

Security and reliability fixes

Compatibility: `PortStore.namedBatch` now takes the seat that asks as its second argument and answers the batch the gesture landed in (`NamedBatch.batch`). A gesture given a batch through `PortStore.applyAll` or `PortStore.undo` lands in the batch its result's ops carry, no longer in the name itself, and is taken back by that batch, as a page takes one back by the batch its acknowledgment names; an acknowledgment for a change that made nothing names no batch. A gesture named before this version and sent again after it is made again, and a page open across this version may read a list again once.
