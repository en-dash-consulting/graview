---
"@graview/core": patch
"@graview/ship": patch
"@graview/skills": patch
---

Security and reliability fixes.

Compatibility: new optional `StoreOptions.authorsApartKey`, which `openStore` sets from the app's own secret; new `SEAT_HEADERS.past` and `SEAT_HEADERS.forPast` (`@graview/ship`), which `seatHeaders` writes and `seatFromHeaders` reads. Some of what an app serves changes; details follow in the release notes.
