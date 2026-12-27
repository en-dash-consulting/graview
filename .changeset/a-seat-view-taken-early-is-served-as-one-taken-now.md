---
"@graview/core": patch
"@graview/tools": patch
---

A seat's view of an app that keeps nothing from it is a view of its own that reads the store's own answers, rather than the store itself; the host's own seat is still the store. A seat a sight keeps records from now reads only what is new as the log grows: ten acts on a 2,000-op log read about 40,000 of the ops' fields and now read under 500. `logSeenBy` hands a copy, as a view's `log.all()` does, and `readsAsTheStore(view, store)` says whether a seat's view reads the store as it is right now. Security and reliability fixes for a seat's view.

Compatibility: `store.seenBy(seat)` for a seat nothing is kept from, other than the host's own, is a view of the store rather than the store itself, so the two are no longer `===`; `readsAsTheStore` says what the comparison used to.
