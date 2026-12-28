---
"@graview/core": patch
"@graview/ship": patch
---

Security and reliability fixes. `@graview/core` names what only the store keeps of an epoch, `STORE_ONLY_EPOCH_FIELDS` (`removed`, `writers`, `published`, `declines`, `bound` and `far`), and `epochForExport(epoch)` hands an epoch without them, and so never `whole`: what every seat is served of an epoch, and what a host keeps of a bundle's checkpoint that a person downloads or uploads.

Compatibility: additive on `@graview/core`: `STORE_ONLY_EPOCH_FIELDS`, `epochForExport` and the `StoreOnlyEpochField` type. A seat's `log.epochs()`, `lastEpoch()` and `horizonEpoch()`, and the checkpoint of the bundle `/graview/export` hands a seat, carry none of those fields; the system's read of the store, and a host's export of its own store, keep them.
