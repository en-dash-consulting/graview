---
"@graview/core": patch
"@graview/ship": patch
---

Security and reliability fixes

Additive: a store, and a store served through its port, takes `knownSeats`, the seats the host knows are its members, as `seatOf` answers them. `createStoreHandler` hands it the ids of `people` where the host gives them as a list.

Compatibility: Some of what an app serves changes; details follow in the release notes.
