---
"@graview/core": patch
"@graview/ship": patch
---

Security and reliability fixes. `@graview/core` names what only the store keeps of an epoch, `STORE_ONLY_EPOCH_FIELDS` (`removed`, `writers`, `published`, `declines`, `bound` and `far`), and `epochForExport(epoch)` hands an epoch without them, and so never `whole`, for what a host hands outside the store.

Compatibility: additive on `@graview/core`: `STORE_ONLY_EPOCH_FIELDS`, `epochForExport` and the `StoreOnlyEpochField` type.
