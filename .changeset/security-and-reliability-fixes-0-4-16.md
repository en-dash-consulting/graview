---
"@graview/core": patch
"@graview/ship": patch
---

Security and reliability fixes.

Compatibility: new optional `seatNow` on `StoreOptions` (and `Store.seatNow`) and on `createStoreHandler`'s options. Some requests from people who aren't members are now refused; details follow in the release notes.
