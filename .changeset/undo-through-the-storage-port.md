---
"@graview/core": patch
---

A change is taken back through the storage port. `PortStore.undo(batches, { author })` runs the memory store's own undo on a store of the act's size whose log is the port's from core's undo horizon to the head, so it takes back the same ops, judged by what the seat may do now over the log as the seat sees it, and refuses a batch behind the horizon in the same words. The horizon is where `store.checkpoint` puts it, the last 1,000 ops or the last 90 days, whichever keeps more, unless `undoHorizon` says. An act run again past its working set keeps the batch id it first drew.

Compatibility: additive. `PortStore.undo` and `PortStoreOptions.undoHorizon` are new.
